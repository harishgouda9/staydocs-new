# StayDocs — Build Log

Newest entry at top. Each entry written by the swarm at phase completion.
Agents: search Ruflo memory for `phase-log` tag before starting a phase.

---

## P5 — Per-property gating sweep + paywall header + guest feedback (Max) (2026-07-25)

> Finishes what P1/P1a started. Three parts: the paywall header now says "Plans
> are per property" with the active property's name (the 3-segment control and
> computed savings already existed from P1a); the account→per-property gating
> sweep is COMPLETE — zero application callers of `current_user_is_pro` remain;
> and the Max-only guest-feedback feature ships end to end, reusing the WhatsApp
> pipeline's plan/execute/sink shape. The Razorpay routes needed NO changes —
> P1a already handled {propertyId, tier, period} with server-derived amounts.

### Part B — the sweep (what actually moved)
- `lib/pro.ts` DELETED (with `__tests__/pro.test.ts`); demo-store + tests read
  `TIER_LIMITS.free` from `lib/tiers.ts`. `getProStatus()` in
  `lib/actions/billing.ts` was dead code — deleted with `currentUserIsPro`.
- `lib/hooks/useProfile.ts` → identity-only (name + email). Plans are per
  property, so "is this owner Pro?" no longer has an answer; the Profile screen
  already renders per-property pills from the switcher context.
- `lib/hooks/useWhatsapp.ts` reads `property_tier(activePropertyId)` and scopes
  to the ACTIVE property (was: account RPC + "first property" — wrong the moment
  an account held two). `lib/actions/whatsapp.ts`: every action takes an explicit
  propertyId + assertPropertyScope; the screen passes its captured id.
- `/api/ocr/scan` meters the property the SCREEN declared (captured at open),
  not the owner's first property; `useOcrScan` sends it, `FromScreenshot` gates
  the trigger until the id resolves (race → misleading "couldn't read" copy).
- `__tests__/per-property-gating.test.ts` (new): one account, one Free + one
  Pro/Max property, driving every enforcement point twice — room create, booking
  monthly cap, WhatsApp enable, calendar-link connect, instant-sync connect,
  feedback enable. An account-level check would fail all of them.

### Part C — guest feedback requests (Max only)
- `supabase/migrations/0011_guest_feedback.sql` (APPLIED by owner):
  `feedback_settings`, `feedback_log` (RLS mirrors whatsapp_log; server-insert
  only; `guest_ref` is MASKED first-name + last-4 — never a full phone),
  `bookings.feedback_opt_in` (default false = silence), and a partial unique
  index on (booking_id) where sent — one ask per guest, ever.
- `lib/feedback.ts` pure core (template render = preview = sent; eligibility:
  checkout-day + direct source + explicit opt-in + phone; OTA guests never
  messaged). `lib/feedback-send.ts` plan/execute with injectable sink, retry ×2,
  one bad recipient never crashes the run. Cron `/api/feedback/send-requests`
  at 06:00 UTC (11:30 IST, after checkout) — PARALLEL to the summary cron.
- `lib/whatsapp-bsp.ts`: `sendFeedbackTemplate` reads BSP_FEEDBACK_TEMPLATE_ID —
  a SEPARATE approved template; the feature is inert until it exists.
- Settings → "Guest feedback requests" screen: Max = toggle/time/review-link/
  consent note/live preview/sent log; Free+Pro = upsell with Max pill. The
  opt-in checkbox lives in QuickAddForm's details section.
- Post-review fix: send-time and review-link saves are scope-checked but NOT
  tier-gated (mirrors WhatsApp) — a property that LOST Max can always turn the
  feature off; only ENABLING requires Max. Regression-tested.

### Login incident #2 (same session)
"Can't log in, no error" — localhost proven healthy end to end (password grant
200; crafted ssr cookie → /today 200; no cookie → 307 /login; all migrations
0006–0011 live; auth log shows the owner's sign-ins SUCCEEDING). Root cause:
origin/main sat at 2026-06-23, so the DEPLOYED app predated the 2026-07-16
login fixes. Fix = this push.

### Gates
`tsc` 0 errors · lint clean · audit:tokens clean · vitest 53 files, 503 passed /
1 skipped · `npm run build` succeeds. SQL 0010/0011 confirmed applied via the
REST schema probe.

---

## P4 — Channels screen: instant sync hero, calendar link demoted (2026-07-24)

> A pure UI reorder over components that already worked. Instant sync used to sit
> BELOW the calendar link, which told owners the slow free method was the main
> event. Now instant sync is the hero at the top of the screen and the calendar
> link is a collapsed row underneath it. No sync logic moved: `lib/ical/*`,
> `lib/availability.ts` and `no_double_booking` are untouched.

### What changed
- **`components/channels/instantSyncCopy.ts`** (new). One home for the screen's
  copy — hero title/subtitle, the three benefit lines (each with its Lucide icon),
  the two speed-strip lines, the calendar-link helper, and `upsellLine()`. The
  upsell price is DERIVED from `PLAN_MATRIX.pro.monthly` via `rupees()` +
  `formatINR()`, so a price change can't leave stale copy behind.
- **`components/channels/InstantSyncHero.tsx`** (new). The hero card: `sage-bg`
  fill, `rounded-card` (14), a 3px sage left-accent bar, title "Instant sync",
  subtitle "Your rooms update on every site in seconds", three sage-icon benefit
  rows at 14px/400, and the speed strip (sage dot "updates in seconds" vs ink-3 dot
  "every 30 minutes to a few hours" — dots and text, no table). Then one of four
  bodies: skeleton, retry card, the ink 48px "Turn on instant sync" CTA, the
  amber-tint upsell footer, or the connected status chips.
- **`components/channels/InstantSyncSection.tsx`** (refactored). The old section
  shell, free-tier upsell card and connect card moved to the hero; what remains is
  `InstantSyncConnected` — the per-site method chips, room groups, resync and turn
  off, behaviour unchanged from CX3. It now renders exactly ONE property (the
  active one) instead of mapping over every property on the account.
- **`components/channels/CalendarLinkSection.tsx`** (new). The whole CS1
  calendar-link UI, extracted and collapsed behind a plain row: "Calendar link" + a
  sage-bg "Free" pill + a chevron. Expanded it shows the helper line, the connect
  cards, the per-room export links — all unchanged — plus the free cap notice.
- **`components/channels/ChannelsScreen.tsx`** — now a thin orchestrator: header,
  flash, conflicts, hero, calendar section. All the iCal handlers moved into
  `CalendarLinkSection` (the file was heading past the 500-line rule).
- **`SwitchToInstantConfirm`** gained one benefit line reused verbatim from the
  hero copy ("A walk-in here blocks the room everywhere in seconds").
- **`__tests__/ChannelsScreen.test.tsx`** (new, 13 tests).

### Key decisions
| Decision | Reason |
|----------|--------|
| The free/paid branch reads the **active property's** tier (`activeProperty.tier` from `listProperties`), not `state.limit` | Plans are per property (P1). `getInstantSyncState` still derives `limit` from the ACCOUNT tier, so an account holding one Pro property was hiding the upsell on its Free ones. This is the display gate only — the server keeps its own allowance check on connect |
| `connected` is checked BEFORE `free` | A connection only exists on a paid property (the server caps it), and the demo fixture ships connected. Checking free first would have pitched at an owner who is already synced |
| `useInstantSyncHero()` is exported and called by the screen too | With the feature flag off the hero renders nothing, and the calendar link becomes the ONLY way to sync — it must not start collapsed. React Query dedupes the second call, so it costs nothing |
| Collapse state in `sessionStorage`, applied in an effect (not the `useState` initializer) | Reading storage during render differs between server and client and breaks hydration. The effect also re-runs on `defaultOpen`, because the hero resolves a beat after the section first renders |
| `InstantSyncConnected` renders one property, not a list | Every other read on this screen is already property-scoped (P3); the section was the last account-wide view left on it |
| Benefits + speed strip stay visible when connected | It is the hero; the pitch is the point of the phase, and demo mode must render it fully |
| Accent bar is a 3px `<span>` inside `overflow-hidden rounded-card`, not `border-l` | Gives a crisp bar that follows the card's corner radius |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npm run lint` — clean · `npm run audit:tokens` — clean (no new hex) · `npx vitest run` — **52 files, 480 passed / 1 skipped** (+13) · `npm run build` — succeeds.
- No SQL in this phase.

### Next phase
Owner gate on the phone: a Free property shows the hero with the upsell and an
expandable calendar-link section; a Pro property shows "Turn on instant sync".

---

## P3 — Property-scope isolation guards (the three layers) (2026-07-23)

> The exclusion constraint already makes cross-property double-bookings
> impossible — rooms are property-scoped, so that risk never existed. What
> multi-property actually introduced is the WRONG-PROPERTY WRITE: a booking saved
> against property A that references a room of property B, a calendar link mapped
> into another property's rooms, an override written through a form left open
> while the owner switched. Three layers now guard that, mirroring the conflict
> engine's philosophy — and every one of them sits AROUND the engine, never inside
> it. `lib/availability.ts` and `no_double_booking` are untouched.

### What changed
- **Layer 2 — `lib/property-guard.ts`** (new). `assertPropertyScope(supabase, {
  propertyId, roomId?, roomIds?, bookingId?, channelId? })` re-reads the referenced
  rows and proves each chains up to that property, returning a typed `ScopeError`
  (added to `lib/errors.ts`) rather than throwing. Fails closed: a row that cannot
  be seen at all is as much a scope failure as one in the wrong property. EVERY
  write action now takes an explicit `propertyId` and calls it BEFORE writing —
  `createBooking`, `updateBooking`, `markBalancePaid(propertyId, id)`,
  `cancelBooking(propertyId, id)`, `setDayOverrides`, `createRoom(propertyId, …)`,
  `updateRoom(propertyId, …)`, `connectChannel`. No action infers the property
  from a roomId any more — inference is the bug.
- **Layer 1 — client scoping.** `lib/hooks/keys.ts` is now the single home for
  every key family (bookings, channels, stats, notifications, instant-sync,
  whatsapp), each property-scoped, with bare `*All` prefixes kept for invalidation.
  A `PROPERTY_SCOPED_KEYS` registry exists purely so the sweep test can walk it.
  `useChannels` / `useNotifications` / `useStats` now filter their reads by
  property as well as key by it.
- **Layer 1 — captured property.** `useCapturedPropertyId()` latches the property
  when a form OPENS (first non-null, so it still works if the list is mid-load).
  Quick add, the OCR review, booking edit, the calendar block/price panels and the
  channel connect sheet all use it, and `PropertyScopeNote` renders
  "Adding to: Sunrise Homestay" whenever the account holds more than one property.
  `propertyId` is part of `bookingInputSchema` and `OverrideInput`, so it travels
  with the offline queue too (`cancel`/`markPaid` payloads carry it explicitly).
- **Layer 3 — `0009_property_scope.sql`** (new, print-only). A **trigger** enforces
  that a channel's `room_mapping` only references rooms of the channel's own
  property; `syncChannel` re-checks the same invariant on EVERY run and flags the
  channel instead of importing (the feed is not even fetched); `connectChannel`
  checks it too so the owner gets friendly copy on the happy path. Plus
  `notifications.property_id` + per-property indexes on notifications,
  whatsapp_recipients, whatsapp_log, sync_conflicts and channels.
- **Notifications** are now raised with the property they concern, read as "this
  property + account-level", and render a property-name prefix when the account
  holds more than one.

### Key decisions
| Decision | Reason |
|----------|--------|
| A **trigger** for the channel-mapping invariant, not connect-time validation alone | Connect is one writer today, but sync, switchover and ingest all rewrite channel rows, and any future writer would silently bypass a code-only check. A trigger cannot drift. The action validates too, purely so the owner sees friendly copy instead of a raw constraint error |
| Guard returns a typed result, never throws | Matches the result-not-throw contract every action already uses; a thrown error would be redacted by Next in prod |
| Guard fails closed on an unreadable row | "I cannot prove this is yours" must be refused, not allowed |
| `propertyId` is in the booking/override SCHEMA, not a side argument | It then travels automatically with the offline outbox and demo store; a side argument would have been forgotten on replay |
| Forms latch the property on open | The switcher race is the realistic failure: the owner opens Quick add, switches, submits. The write must land where they started |
| Booking cap still fails open | Unchanged from P1 and deliberate — a soft limit must not block a real guest |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npm run lint` — clean · `npm run audit:tokens` — clean · `npx vitest run` — 51 files, **467 passed / 1 skipped** (+19).
- Channex write-hook tests re-run explicitly (`channex-outbound-wiring`, `channex-fullsync`) — 12/12, push pipeline unaffected.
- SQL **not** run — printed to chat for the owner to paste.

### Accepted gaps
- The WhatsApp and Channex actions already take a `propertyId` and are RLS-scoped,
  but do not yet call `assertPropertyScope`; their screens are rebuilt in **P4**.
- `useInstantSync` / `useWhatsapp` are property-KEYED (so switching re-fetches) but
  their server actions still resolve the owner's first property — also P4.
- The 0009 trigger is not exercised by the test suite (no DB in vitest); it is
  covered by the connect + sync tests at the code level and must be verified on the
  branch DB when the migration is applied.

### Next phase
P4 — channels screen: instant-sync hero, calendar link demoted.

---

## P2 — Property switcher + add a property (the top-bar flow) (2026-07-23)

> The top bar's property name became a switcher. Tap it for "Your properties" —
> every property with its own plan pill, location and room count, a sage check on
> the active one — switch, and every tab re-renders with that property's data.
> Plus "Add a property", which reuses the onboarding form, and per-property
> "Manage plan". The active property is server-persisted, so it survives a reload
> and a new device.

### What changed
- **`supabase/migrations/0008_active_property.sql`** (new, print-only) — the first
  `profiles` table, deliberately tiny: `id` → auth.users and
  `active_property_id` → properties (`on delete set null`, so deleting the active
  property can't strand the owner), RLS self-only. Identity stays in auth.users.
- **`lib/actions/properties.ts`** (new) — `listProperties()` returns every property
  with its OWN tier and room count plus the resolved active id (persisted, falling
  back to the first property) in one round trip; `setActiveProperty()` validates
  ownership before writing; `createPropertyWithRooms()` moved here as the ONE
  creation path, now enforcing `MAX_PROPERTIES_PER_ACCOUNT` server-side and making
  the new property active. `app/(auth)/onboarding/actions.ts` deleted.
- **`components/property/PropertyRoomsForm.tsx`** (new) — the property+rooms form
  extracted so auth onboarding and the in-app add screen share it and cannot drift;
  `OnboardingForm` is now a thin wrapper that only decides where you land.
- **`components/providers/ActivePropertyProvider.tsx`** (new) — the active id,
  mirrored client-side over the persisted value. Switching sets the local id FIRST,
  which re-keys every property-scoped query; persistence happens in the background.
- **`lib/hooks/keys.ts`** — keys are property-scoped: `active(propertyId)` /
  `lists(propertyId)`, with bare `activeAll` / `listsAll` prefixes kept for
  invalidation (React Query matches by prefix, so the ~40 invalidation call sites
  needed no propertyId threading — only the exact-key optimistic reads/writes did).
- **Data hooks now filter by property** — `useBookingsData`, `useAllBookings`,
  `usePropertyStats`: rooms are fetched for the property first, then bookings and
  overrides are scoped `.in("room_id", …)`. The optimistic mutations
  (`useBookingMutations`, `useDayOverrides`) read/write the active property's exact
  cache entry.
- **`TopBar`** — the property block is the switcher trigger: name + chevron + plan
  pill, date beneath. 56px bar unchanged; the chevron shows even with one property
  so owners discover multi-property. **`PropertySwitcherSheet`** + **`PlanPill`**
  (Free grey / Pro amber-tint / Max amber) are new; `Sheet` gained an opt-in
  `grabHandle`.
- **`app/(tabs)/properties/new`** (new) — the pushed add screen (nav hidden), and
  the paywall + profile now follow the ACTIVE property (profile lists every
  property with its plan and a per-property "Manage plan").

### Key decisions
| Decision | Reason |
|----------|--------|
| Prefix keys for invalidation, exact keys only for optimistic writes | React Query matches by prefix, so ~40 `invalidateQueries` sites kept working untouched — the full sweep stays P3's job |
| Switching sets the local id before persisting | The id IS the cache key; flipping it first is what produces skeletons instead of a flash of the other property |
| A new property is always Free | It has no subscription yet, so the free room cap applies regardless of what the owner's other properties are on |
| `profiles` holds only the active pointer | Name/email stay in auth.users — this table must not become a second identity source |
| Stats scoped too, channels/WhatsApp not | Stats is reachable from Today and would have shown combined numbers; the channel/WhatsApp actions resolve their property server-side, which is P3's "every write action takes an explicit propertyId" |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npm run lint` — clean · `npm run audit:tokens` — clean · `npx vitest run` — 49 files, **448 passed / 1 skipped** (+22 new).
- SQL **not** run — printed to chat for the owner to paste into Supabase.

### Accepted gaps
- **Manual gate still outstanding**: create a second property on the phone and
  switch back and forth — Today/Calendar/Bookings must show only the active
  property with no flash of the other's content.
- Channels / WhatsApp / instant-sync still resolve "the owner's first property"
  server-side, so those screens ignore the switcher until **P3** threads an
  explicit `propertyId` through every action (and **P4** rebuilds the channels
  screen). `useAccount` / `useProfile` still fetch the first property's name for
  identity only — the top bar reads the active property.
- Forms do not yet capture their property at open time (a mid-flow switch could
  retarget a write) — that is P3's Layer 1.

### Next phase
P3 — property-scope isolation guards: the exhaustive query-key sweep, an explicit
`propertyId` on every write action, and `assertPropertyScope` as the server backstop.

---

## P1 + P1a — Per-property plans: free/pro/max × three billing periods (2026-07-23)

> Plans stopped being an account-wide boolean and became a property's own
> property. Every property independently carries free / pro / max, and a paid
> property is bought for one of three periods — monthly, six months, or annual.
> One Razorpay order = one property × one tier × one period. P1a (the third
> period) was folded into P1 rather than run after it, because P1 had not been
> run and P1a's Pro/Max × period matrix cannot sit on the old single-tier model.

### What changed
- **`supabase/migrations/0007_per_property_plans.sql`** (new, print-only) — STEP 1
  is a hand-run `alter type plan_type add value if not exists 'half_yearly'`
  (Postgres cannot use a new enum value in the transaction that adds it, and the
  SQL editor wraps a paste in one); STEP 2 opens with a guard that RAISES if STEP 1
  was skipped. Then: `subscriptions.property_id` + backfill of active rows to the
  owner's first property + `(property_id, status)` index; `property_tier()` /
  `property_is_paid()` (SECURITY DEFINER, scoped with `owns_property()`);
  `current_user_is_pro()` rewired to `tier <> 'free'` so account-level callers keep
  working through P1–P4; `ocr_usage` re-keyed to `(property_id, month)` with
  `increment_ocr_usage(uuid)` — the 0-arg version is KEPT as a delegating wrapper.
- **`lib/billing.ts`** — rewritten as the tier × period matrix, the single source of
  truth for money: `PLAN_MATRIX` (pro 99900/549000/999000 · max 149900/819000/1499000
  paise), `planAmountPaise(tier, period)`, `periodMonths`, `periodEnd`,
  `savingsPercent` (COMPUTED, never hardcoded), `perMonthRupees`, `PERIOD_META` /
  `TIER_META`, and `isTier` / `isPeriod` guards used at the server boundary.
- **`lib/tiers.ts`** — `max.roomsPerProperty` 25 → **100** (owner confirmation; the
  docs/12 table supersedes docs/08), `MAX_PROPERTIES_PER_ACCOUNT = 10`, the
  `propertyTier` / `propertyIsPaid` readers (fail-closed to free), and pure
  `roomCapReached` / `bookingCapReached` / `icalChannelCapReached`.
- **Money path** — `create-order` now takes `{propertyId, tier, period}`, confirms the
  property belongs to the caller, and derives the amount server-side; `verify` binds
  the captured payment to `planAmountPaise(tier, period)`, fails closed on a
  null/unknown/free tier or period, and writes `period_start/period_end` via
  `periodEnd`. HMAC, capture re-check, and idempotency are untouched.
- **Enforcement is per property** — rooms (count scoped to the property), onboarding
  (a new property is always free), bookings (cap scoped to the booking's property;
  `propertyId` threaded from the room `createBooking` already fetched, removing a
  redundant query), OCR (metered per property), WhatsApp (that property must be
  paid), channels (**new** free = 1 calendar link cap — it never existed in code),
  Channex (that property must be paid, replacing the account-wide count).
- **Paywall** — a 3-segment period control (48px, radius 10, active = ink fill/white
  text) plus one selectable card per tier showing that period's price, the per-month
  equivalent, and the computed amber-tint savings pill; per-property framing and a
  new `getPropertyBilling` read-side. "No auto-charge" copy preserved.
- **Tests** — `billing` (6 SKUs, savings, per-month, `periodEnd` clamping edges),
  `billing-actions` (the real reader; a pre-existing `annual` row still parses),
  `tiers` (per-property caps), `paywall` (price + savings per segment).

### Key decisions
| Decision | Reason |
|----------|--------|
| `plan` column keeps storing the PERIOD; `tier` stores the tier | 0003 named the enum `plan_type` for the period and 0006 added `tier`. Renaming a live money column was not worth the risk |
| Max = **100 rooms per property** | Owner confirmation; the docs/12 table supersedes docs/08's 25 |
| Enum add is a hand-run STEP 1 **plus** an apply-time guard | STEP 2 references nothing from STEP 1, so a skipped STEP 1 would apply cleanly and only fail at the first 6-month checkout |
| 0-arg `increment_ocr_usage()` kept as a wrapper, not dropped | Postgres resolves overloads by signature — dropping it silently stops metering for any instance still on the old signature mid-rollout |
| `property_tier()` scoped with `owns_property()` | SECURITY DEFINER bypasses the subscriptions RLS policy; without it any signed-in user could read any property's tier by id |
| OCR fails **closed**, the booking cap fails **open** | A vision call is real COGS; a booking cap is a soft limit, and blocking a real guest on a meter blip breaks the one promise this app makes |
| `getInstantSyncState` display left account-level | Only the enforcement gate moved per-property; the channels screen is redesigned in P4 |
| Client `useProfile` / Profile "Plan" left account-level | `current_user_is_pro()` is still correct; per-property plan pills arrive with the P2 switcher |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npm run lint` — clean · `npm run audit:tokens` — clean · `npx vitest run` — 47 files, **432 passed / 1 skipped**.
- Reviewed by a 5-lens adversarial pass (money path, per-property scoping, migration, paywall/tokens, test coverage); 8 confirmed findings fixed or consciously accepted, 7 refuted.
- SQL **not** run — printed to chat for the owner to paste into Supabase.

### Accepted gaps
- **Manual gate still outstanding**: test-card purchase on the 6-month segment → `half_yearly` row, `period_end` exactly +6 months, property unlocks.
- Paywall property context is the owner's **first** property until the P2 switcher.
- `TIER_LIMITS.properties` / `totalRooms` remain unenforced legacy; `MAX_PROPERTIES_PER_ACCOUNT` is enforced when P2's add-property flow lands.
- Renewal-reminders cron needs **no** change — it selects on `period_end` and is tier/period agnostic (confirmed).

### Next phase
P2 — property switcher + create property (top-bar flow), which also retires the six independent "first property by created_at" reads.

---

## Channex CX5 — outbound wiring: delta detection in the write paths + sweeper (2026-07-18)

> Every availability-changing save now pushes to Channex as it happens — the
> certification's "detects changes as they happen" requirement, living in the
> real save paths. A booking create/edit/cancel, a block/unblock, a price
> override, a room edit inside a synced category, and even an iCal-imported MMT
> booking each enqueue a `channex_outbox` delta immediately after the
> conflict-checked write commits, then kick `processOutbox` off the hot path via
> `after()`. A rejected or rolled-back write never enqueues; N queued deltas
> still coalesce into ≤ 2 Channex calls per property. The pg_cron sweeper
> retries anything the immediate kick missed.

### What changed
- **`lib/channex/deltas.ts`** (new) — delta detection with PURE span math
  (`nightSpan` = inclusive [check_in .. check_out−1]; `bookingEditDeltas`
  returns the OLD and NEW spans, [] for a details-only patch) behind an
  injectable `DeltaStore` (roomContext + enqueue). The real store resolves
  room → property → live connection → containing LIVE room group on the
  service-role client (`channex_outbox` is service-role-insert-only). Rooms
  outside every live group and non-connected properties are skipped — the
  availability Channex sees cannot have changed. `pushDeltasAndKick` is the
  iCal executor's flag-gated, never-throwing enqueue+kick.
- **`lib/channex/write-hooks.ts`** (new) — `channexAfterBookingWrite` /
  `channexAfterOverrideWrite` / `channexAfterRoomWrite`: enqueue synchronously
  after the commit, kick `processOutbox(propertyId)` inside `after()` so the
  owner never waits on a Channex HTTP call. Best-effort by contract — a save
  NEVER fails because of sync; a lost delta heals on the nightly full sync.
- **Write paths wired** — `lib/actions/bookings.ts` create (post-insert),
  update (pre-reads the old row; enqueues BOTH spans), cancel (frees the span);
  `lib/actions/overrides.ts` block/unblock → `kind:'availability'`, price →
  `kind:'restrictions'`, note-only saves skip; `lib/actions/rooms.ts`
  updateRoom re-projects a synced room's category across the 500-day horizon
  (membership itself changes via createRoomTypeGroup → immediate fullSync).
- **`lib/ical/sync.ts`** — the CX5 additive hook (the one allowed iCal touch):
  applied inserts/updates collect `BookingDelta`s (updates push old + new
  spans) and `pushDeltasAndKick` runs after the success stamp — an MMT
  calendar-link booking reaches Airbnb/Booking.com via Channex in seconds.
- **`app/api/channex/process-outbox/route.ts`** (new) — Bearer `CRON_SECRET`
  (same pattern as `/api/ical/sync-all`), 200-skip when `CHANNEX_ENABLED` off.
  Default: drain due outbox rows across all properties. `?task=full-sync`:
  nightly per-property 500-day resync, sequential (naturally staggered).
  `?task=reconcile`: pull the unacked booking-revisions feed and re-run ingest
  (replays dedupe + re-ack) — the docs/07 §3.5 lost-webhook net.
- **`docs/CERTIFICATION-RUNBOOK.md`** (new) — all 14 certification tests
  mapped to real UI actions + code paths (file:line), the pre-flight
  questionnaire answers, and the pg_cron SQL (sweeper every minute; full sync
  22:00 UTC / 03:30 IST; reconcile 22:20 UTC) — printed, NOT run.
- **Tests** — `__tests__/channex-deltas.test.ts` (13: span math, both-spans,
  non-Channex property enqueues nothing, ungrouped room skipped, 3 changes →
  1 coalesced call, override kinds, room horizon) and
  `__tests__/channex-outbound-wiring.test.ts` (7: REAL actions over a scripted
  Supabase stub — create fires the hook; Layer-2 conflict and a Layer-3
  exclusion rollback fire nothing; update passes BOTH spans; cancel frees its
  span; the REAL `syncChannel` hands an imported stay to `pushDeltasAndKick`).

### Gates
- `npx tsc --noEmit` clean · `npm test` 408 pass / 1 skip (44 files; +20) ·
  `npm run lint` clean · `npm run audit:tokens` clean · `npm run build` clean
  (`/api/channex/process-outbox` registered).
- Staging gates pending owner run: price change in the UI → restrictions call
  in Channex staging logs ≤ ~5s; add a booking → availability drops on the
  Channex dashboard; sync a test iCal event into a Channex-connected property →
  availability push fires; kill the network mid-push → sweeper recovers.
  4 green → book certification.

---

## Channex CX4 — webhook ingestion + revisions + ack + switchover adoption (2026-07-18)

> An OTA booking now lands on the StayDocs calendar seconds after the guest books:
> Channex POSTs the global webhook, the route verifies the shared secret
> (constant-time), answers 200 immediately, and the real work runs after the
> response — pull the revision by id (webhooks arrive out of order; payloads are
> never trusted), place it into the mapped room group, and write it through the
> same Layer 2 + Layer 3 conflict discipline as a walk-in. A booking that cannot
> fit is parked in `sync_conflicts` with a loud notification and an availability
> push (0 for those nights) — the calendar is never corrupted. Every revision is
> acked — success, adoption, conflict, or error-after-parking — and the
> `channex_booking_revisions` PK makes any replayed delivery a re-acking no-op.

### What changed
- **`lib/channex/ingest.ts`** (new) — the contract + pure protocol layer: PURE
  `normalizeRevision` (JSON:API or flat → stays; multi-room bookings become one
  stay per room entry, keys `channex:{bookingId}` / `:N`), `mapOtaSource`,
  `verifyWebhookSecret` (sha256 + timingSafeEqual), the webhook zod envelope,
  and the `IngestStore` contract. **`lib/channex/ingest-run.ts`** (new) — the
  `ingestBookingRevision` orchestrator and the `handleWebhookEvent` dispatcher.
  All I/O behind the injectable `IngestStore` + `api` pair (the WhatsApp
  SummarySink pattern) so the whole flow is unit-tested in memory. Writes use
  the placement planner as the fresh Layer-2 re-check and
  catch the exclusion violation (SQLSTATE 23P01) SPECIFICALLY — no blanket
  catch-as-conflict (the iCal engine's older pattern is not copied). Modified
  keeps the guest's current room when it still fits; a modify that can't fit
  leaves the original untouched. Cancel is a status change, never a delete.
- **Switchover adoption** — before inserting a stay with no `channex:` row, an
  exact match (same property + source + check_in/check_out) still carrying that
  OTA's iCal key (`booking:uid` …) is ADOPTED: key updated in place, room kept,
  outcome `adopted`, no availability push (occupancy unchanged). A different
  OTA's iCal booking is never adopted or disturbed.
- **`lib/channex/ingest-store.ts`** (new) — `supabaseIngestStore` over the
  service-role client (webhooks have no user session). Revision begin/finish
  (PK dedupe via 23505), placement-world reads, adoption lookup, conflict rows
  (`channel_id` null — deduped in code on property + uid + open), notifications
  via the shared `createNotification`, `enqueueAri` + `processOutbox` kick.
- **`app/api/channex/webhook/route.ts`** (new) — secret check → zod envelope →
  200 fast, processing via Next 15 `after()`. 401 on bad secret, 400 on
  malformed JSON, 200-and-drop when `CHANNEX_ENABLED` is off. Sentry warnings
  carry ids only, never guest PII. `non_acked_booking` → Sentry warning +
  re-run (replay re-acks); `sync_error` → owner notification; `ari` → dropped
  when `CHANNEX_USER_ID` matches (echo prevention), logged otherwise;
  unmapped-room/rate events run the normal ingest and park with the
  "Booking needs a room group" alert.
- **`__tests__/channex-ingest.test.ts`** (new, 17 tests) — replay dedupe,
  adoption exactly-once + cross-OTA isolation, conflict parked + still acked +
  availability-0 span, modify-that-can't-fit leaves the original untouched,
  modify-that-fits pushes both spans, cancel frees the nights, secret
  rejection, unmapped parking, dispatcher routing. The in-memory store mimics
  the exclusion constraint with the same half-open overlap.

### Gates
- `npx tsc --noEmit` clean · `npm test` 388 pass / 1 skip (42 files; +17) ·
  `npm run lint` clean · `npm run audit:tokens` clean · `npm run build` clean
  (`/api/channex/webhook` registered as a dynamic route).
- Staging gate (certification test 11) pending owner run: create/modify/cancel a
  test booking in the Channex Booking CRS app → appears/updates/cancels on the
  phone in seconds; conflict case → conflict card; every revision acked; an iCal
  channel on another property still imports. Screenshot it.

---

## Phase 11 — offline-first + performance + PWA + monitoring (2026-06-12)

> The front desk keeps working with no connection. The last-known Today / Bookings /
> Calendar now render instantly on a cold OFFLINE launch (the React Query cache is
> persisted to IndexedDB), and add / edit / cancel / mark-paid / block all work
> offline: each applies optimistically, is queued in an IndexedDB outbox keyed on the
> booking's `client_id`, and shows a "Saved offline" marker. On reconnect the queue
> replays oldest-first through the SAME conflict-checked server actions a live write
> uses — so the double-booking guarantee still runs. A booking that loses a race at
> sync time is never dropped: it's captured to `sync_conflicts` and surfaced in the
> existing channels conflict UI for the owner to resolve. The copy is honest about the
> boundary — the instant guarantee is online; offline saves are provisional until they
> sync. Plus: installable PWA (manifest + maskable icons + offline page + service-worker
> runtime caching), Sentry (PII-scrubbed, no replay, traces 0.1) + PostHog (IDs only) +
> `/api/health`, per-route error boundaries, lazy-loaded heavy screens, and
> `prefers-reduced-motion`. Tagged **v1.0.0**.

### What changed
- **No migration needed.** `bookings.client_id uuid unique` + `updated_at` (0001) and
  `sync_conflicts` (0002, nullable `channel_id`) already carried the F8 forward-compatible
  shape, so the offline queue + conflict capture reuse them as-is.
- **Offline core (`lib/offline/`)** — `types.ts` (pure `OutboxItem` union + `targetLocalId`),
  `replay.ts` (PURE: local→server id remap, `classifyResult`, exponential `backoffMs`, and the
  `replayOutbox` orchestrator with injected runners + sinks — fully unit-tested with no browser),
  `db.ts`/`outbox.ts` (IndexedDB via the already-installed `idb`, guarded to no-op under SSR /
  private-mode), `persister.ts` (query-cache Persister), `online.ts` (`isOffline` + `useOnlineStatus`).
- **`lib/actions/sync.ts`** (new) — `reportOfflineConflict`: verifies room ownership on the
  user client, then SERVICE-ROLE inserts the `sync_conflicts` row (authenticated has no INSERT
  grant) + a `sync_error` notification. Never throws across the boundary.
- **Mutations** (`useBookingMutations`, `useDayOverrides`) — each `mutationFn` branches to
  `enqueue` + keep the optimistic `_pendingSync` row when offline; `onSettled` invalidation is
  guarded `if (isOffline()) return` so a paused refetch can't strand a pending row.
- **`QueryProvider`** → `PersistQueryClientProvider` (IndexedDB, 24h, gcTime=maxAge,
  `mutations.networkMode:"always"`, `refetchOnReconnect:false`, never persists demo data).
  **`OfflineSyncProvider`** (in the tabs layout, inside the cache) drains the outbox on
  `online`/mount then reconciles. **`OfflineBanner`** + per-row "Saved offline" / "Needs
  attention" markers + a Quick Add offline hint carry the guarantee-boundary copy.
- **PWA** — `next.config.js` `runtimeCaching` (Supabase GET → StaleWhileRevalidate, fonts/images
  → CacheFirst, navigations → NetworkFirst) + `fallbacks:{document:"/offline"}` +
  `instrumentationHook`. `public/manifest.json` (start_url /today, standalone, portrait, #FBF9F6,
  192+512 maskable). `scripts/gen-icons.mjs` (sharp) generates the icons from the brand mark.
  `app/offline/page.tsx`. Layout `manifest`/apple-touch/`appleWebApp` metadata. Middleware
  matcher excludes manifest / sw / workbox / api/health / offline.
- **Monitoring** — Sentry manual init (no `withSentryConfig`, lower build risk): `instrumentation.ts`
  → `sentry.server.config.ts` / `sentry.edge.config.ts`; browser via `MonitoringInit`. Single PII
  scrubber `lib/monitoring/sentry.ts` `scrubEvent` (strip cookies + auth headers, user→id only),
  `sendDefaultPii:false`, `tracesSampleRate:0.1`, no Replay. PostHog `lib/analytics.ts` (IDs only,
  autocapture + recording off) with pure `lib/monitoring/pii.ts` `stripPii` backstop. `app/api/health`.
- **Perf/errors** — `app/error.tsx` + `app/(tabs)/error.tsx` + `app/global-error.tsx` (RouteError →
  `Sentry.captureException` + `friendlyMessage`); NotificationDrawer + FromScreenshot lazy-loaded
  (`next/dynamic`); `prefers-reduced-motion` in globals.css.
- **Tests** — `offline-replay.test.ts` (the airplane-mode flow: syncs an offline walk-in; a sync-time
  conflict is captured not dropped; in-order replay remaps a later edit onto the new server id; auth
  stops the batch; thrown errors are retryable), `monitoring.test.ts` (Sentry scrubber + PostHog
  IDs-only), `manifest.test.ts` (installability fields + icons exist).

### Key decisions
| Decision | Reason |
|----------|--------|
| `mutations.networkMode: "always"` | Default `online` PAUSES the `mutationFn` offline, so the enqueue branch would never run. Queries stay `online` (hold cache, don't error). |
| Guard `onSettled` invalidation when offline | An offline invalidate creates a paused refetch that resumes on reconnect and could drop the pending row BEFORE replay; the OfflineSyncProvider is the single reconcile point. |
| Conflict → `sync_conflicts` (not kept in the active cache) | "Never drop the entry" = preserve it durably in the conflict queue + alert, reusing the Phase 7 UI; the local optimistic row is allowed to clear on the post-replay refetch. |
| Sentry manual init (no `withSentryConfig`) | Avoids the build-plugin / source-map-upload coupling and keeps a green `next build`; the PII config is identical and centralised. |
| Don't persist demo data to IndexedDB | Demo lives in sessionStorage; persisting it would leak into a real owner's cache after demo exit. |

### Gates
- `npm run build` — success; `/offline` static (precached), `/api/health` present, OCR review split to its own 1.4 kB chunk. Generated `sw.js` contains all six runtime caches + the `/offline` fallback.
- `npx tsc --noEmit` — clean. `npm run lint` — clean (one pre-existing ActionPanel warning). `npm run audit:tokens` — clean.
- `npx vitest run` — 232 passing / 1 skipped (23 files), incl. the new offline-replay / monitoring / manifest suites.
- **Manual gates (deploy/QA):** Lighthouse PWA ≥ 90 (structure verified: manifest + SW + offline + maskable icons + viewport/meta); browser airplane-mode add→reconnect→sync (logic unit-covered); a `Sentry.captureException` reaches the project once a US-region DSN is set.

### Note
This phase shipped alongside an unrelated, concurrent "override notes" feature (`NoteSheet`,
`DayOverride.note` / `OverrideInput.note`, calendar/overrides/demo-store edits) that was present
in the working tree and intermingled at the file level in `lib/bookings.ts` + `lib/hooks/optimistic.ts`.

---

## Phase 10 — notifications + demo final pass (2026-06-11)

> The owner now has one place for everything the app did on their behalf — a bell
> in the Today header with a brick dot when something's unread, opening a right-side
> drawer grouped Today / Yesterday / This week / Earlier. Every alert the app already
> raised (a new OTA booking, a sync clash, a payment, a failed daily summary, an
> upcoming renewal) now flows through a single `createNotification` write that dedupes
> within 24h, so a daily re-sync never double-alerts. Plus the demo "final pass":
> every read/write respects demo mode (sessionStorage only, never Supabase, never
> throws), the demo banner shows on the four tab roots, the 30-booking and 10-scan
> limits open the upsell, and signing up from the demo clears all demo state.

### What changed
- **No migration.** The `notifications` table + `notifications_owner_unread_idx` +
  RLS (owner SELECT/UPDATE own, INSERT server-only) already shipped in
  **`0002_channels.sql`**, and `lib/database.types.ts` already had the types — so
  build-prompt item 1 was already satisfied. `0002` was left untouched (it's already
  print-only-applied); dedupe is application-level, no new index needed at this scale.
- **`lib/notifications.ts`** (new — one module, three layers): PURE helpers
  `shouldDedupe` (the 24h rule), `groupNotifications` (IST day buckets the drawer
  renders), `NOTIFICATION_META`/`metaFor` (per-type Lucide icon + palette tone +
  default title, neutral fallback for unknown types — outcome words only). SERVER
  write `createNotification(client, input)` — the single insert point; the caller
  threads its own service-role client (no second client made), dedupes a same
  `(owner, type, related_entity_id)` row within 24h, best-effort (logs-and-swallows,
  never throws). CLIENT reads `getRecent`/`getUnreadCount`/`markAsRead`/`markAllAsRead`
  — RLS-scoped via the browser client AND demo-aware (demo reads/writes a sessionStorage
  seed, never touches Supabase). A demo seed (`DEMO_NOTIFICATIONS_KEY`) of 3 rows
  (2 unread today + 1 older read) so the demo bell shows a count and the drawer renders.
- **`lib/hooks/useNotifications.ts`** (new): `useUnreadCount` (polls 60s), `useNotificationsList(open)` (fetches only when the drawer is open), and mark-read mutations that invalidate both caches.
- **`components/notifications/`** (new): `NotificationBell` (Today top bar; brick unread dot; opens the drawer), `NotificationDrawer` (right-sliding clone of the bottom `Sheet` — ink/40 overlay, Escape + overlay close, body-scroll lock; grouped sections; "Mark all read"; calm "You're all caught up" empty state), `NotificationRow` (`NotificationRowItem`: type icon, title/body, timestamp; unread = `amber-tint` + left amber strip).
- **Wired `createNotification` at 5 sites** (consolidating the 4 old inline inserts + 1 new): **booking_new** is NEW — `lib/ical/sync.ts` `insertImported` now `.select("id").single()` and returns `{ outcome, bookingId }`, and a successful OTA import raises one `booking_new` keyed on the new booking id (dedupe-safe on re-sync). **sync_error** (sync.ts `captureConflict`), **payment_received** (`razorpay/verify`), **whatsapp_failed** (`whatsapp-send` `supabaseSink.notifyFailure`), and **renewal_due** (`billing/renewal-reminders`) all now call `createNotification` instead of an inline insert. Existing dedupe/idempotency preserved everywhere (renewal keeps its stricter 8-day pre-check; verify stays best-effort so a notification failure can't break activation; whatsapp keeps one-per-property-per-run).
- **Demo final pass**: `components/shell/DemoBanner.tsx` now self-limits to the four tab roots (`/today`, `/calendar`, `/bookings`, `/settings`) via `usePathname()` and renders once in **`app/(tabs)/layout.tsx`** (removed from `TodayView`, which gains the bell). `lib/demo-store.ts` adds `demoBookingCapReached` (≥ `FREE_BOOKING_LIMIT` non-cancelled) enforced inside `evaluateDemoCreate` → a `QuotaExceeded` result the existing `QuickAddForm` upsell already handles; a sessionStorage OCR counter (`recordDemoScan`/`demoOcrCapReached`, `DEMO_OCR_KEY`) the demo branch of `useOcrScan` honours (10 scans → `capped`); and `clearAllDemoState()` (cookie + store + scan counter + notification seed), called from `SignupForm` on a successful signup-from-demo (demo data is NOT migrated).
- **Build-break fix (mine, lead):** the coder skipped `npm run build`, which caught a server/client boundary error — server routes (sync, razorpay, billing) now import `createNotification` → `lib/demo-mode.ts`, which exported the `useDemoMode` React hook, dragging `useEffect`/`useState` into a Server Component. Extracted the hook to **`lib/hooks/useDemoMode.ts`** so `lib/demo-mode.ts` is React-free and server-importable (same reason `middleware.ts` inlines the cookie string). `DemoBanner` imports the hook from the new path.

### Key decisions
| Decision | Reason |
|----------|--------|
| One `createNotification(client, …)` the caller threads its own client into | Every alert site already had a service-role client; making a second one (or reading the service key in a shared module) was needless. Consolidates 4 inline inserts into one dedupe-aware write |
| 24h dedupe only when there's a `related_entity_id` to key on | Property-level alerts (whatsapp_failed) have no entity; their once-per-run guarantee already lives in the executor. Keyed alerts (sync, booking, payment, renewal) can't double-fire on a daily re-run |
| PURE `shouldDedupe` / `groupNotifications` separated from the I/O | The codebase's pure-core pattern — the tester unit-tests the 24h window and the day-bucketing with injected `now`, no DB |
| `useDemoMode` hook moved OUT of `lib/demo-mode.ts` | `demo-mode.ts` must be React-free so server code can reach `isDemoMode` transitively (via notifications.ts) without Next flagging a client hook in a Server Component |
| DemoBanner rendered once in the tabs layout, self-limiting by pathname | "Tab pages only" without repeating `<DemoBanner/>` on every page or leaking onto sub-routes |

### Gates
- `npx tsc --noEmit` — 0 errors.
- `npx next lint` — no warnings or errors.
- `npm run audit:tokens` — all hex within the 23-token palette.
- `npm test` — **212 passed / 1 skipped** (was 189; +23 across `__tests__/notifications.test.ts` — the 24h dedupe window, day-bucketing boundaries incl. 7-day floor, `metaFor` fallback, `createNotification` dedupe via a fake client, demo mark-read/count, a "no `getBrowserClient` in demo" spy + the non-demo contrast, and the 30-booking / 10-scan caps — and `__tests__/NotificationBell.test.tsx` — brick dot present at count>0, absent at 0).
- `npm run build` — succeeds after the demo-mode fix; all 8 API routes + `/today` present (pre-existing Edge `process.version` warning from `@supabase/ssr` in middleware only).

### Notes / gaps (accepted for v1)
- **`conflict_blocked` skipped** (was optional) — raising it from `lib/actions/bookings.ts` would mean constructing a service-role client inside the user-session booking-create hot path (INSERT is service-role-only); the conflict is already surfaced inline in the form (Flow B). The type + meta exist, so it's ready if wired later.
- **2-room demo limit** — nothing to wire: the demo seeds 2 rooms and has no add-room flow. (The real room cap stays enforced at onboarding per Phase 9.)
- **Demo `booking_new` body** is generic ("An Airbnb booking…") since the seed is static; real `booking_new` names the OTA + dates.

### Next phase
Settings polish (S1) / account + sign-out, or the deferred webhook + abandoned-checkout sweep (Phase 9 gaps). Notifications are now feature-complete for v1.

---

## Phase 9 — paywall + Razorpay (one-time Orders) (2026-06-10)

> StayDocs Pro now has a real paywall and a working Razorpay money path. Free
> accounts are capped (2 rooms, 30 bookings/month); Pro is unlimited and unlocks
> the daily WhatsApp summary, screenshot reading, and calendar sync. Payment is a
> one-time Razorpay **Order** (no auto-charge): the owner pays once, we activate
> Pro for the period and remind them in-app before it ends. The activation is
> driven entirely by a server-side **signature verification** — a client can never
> self-grant Pro, and `subscriptions` has no write grant for `authenticated`.

### What changed
- **`supabase/migrations/0003_billing.sql`** (new, **print-only** — apply in the
  Supabase SQL editor; no migration runner is wired). Fills the 0003 gap (files
  skipped 0002→0004 because this billing slice was always meant to be 0003; it
  ships after 0004/0005 in wall-clock order). Adds `plan_type`/`sub_status` enums
  (idempotent `do $$…duplicate_object…$$` guards), the `subscriptions` table
  (per docs/05 §7 + `updated_at`, an `(owner_id,status)` index, and a partial
  unique index on `razorpay_order_id` for idempotent verify lookups), and
  `current_user_is_pro()` (SQL, SECURITY DEFINER, STABLE, scoped to `auth.uid()`).
  **Security crux:** RLS allows owner SELECT only; **no** insert/update/delete
  policy and **no** write grant for `authenticated` — only the service role writes
  subscriptions, and only after the signature is verified. `notifications` is NOT
  re-created here (it already exists from 0002).
- **`lib/billing.ts`** (new, **pure**, client+server-safe): `Plan`, `PLAN_PRICING`
  (monthly ₹399/39900p, annual ₹3990/399000p), `annualSavingsPercent()`→17,
  `planAmountPaise()` (the server-authoritative charge — the client never sends a
  price), `PRO_FEATURES` (outcome words only, no jargon), `isTestKey()`.
- **`lib/pro.ts`** (new, server helper + pure caps): `FREE_ROOM_LIMIT=2`,
  `FREE_BOOKING_LIMIT=30`, `currentUserIsPro()` (RPC; any error/absent⇒false, like
  the OCR route), and pure `bookingCapReached`/`roomCapReached` (tester-friendly).
- **`lib/actions/bookings.ts`**: free-plan **booking cap** in `createBooking` —
  after the room-exists check and AFTER the idempotent-replay early return (so a
  replay never trips the cap), before Layer 2. Counts this IST month's
  non-cancelled bookings across the owner's rooms; over the cap ⇒ a
  `QuotaExceeded` result. Pro skips the count.
- **`app/(auth)/onboarding/actions.ts`**: free-plan **room cap** before inserting
  rooms (a new owner is free; >2 rooms ⇒ friendly QuotaExceeded copy). Onboarding
  is the ONLY room-creation chokepoint today — see gaps below.
- **`lib/actions/billing.ts`** (new, `"use server"`): `getProStatus()` — RLS-scoped
  read of the owner's active subscription (plan + period end) for Settings/paywall.
  Never throws (degrades to not-Pro). The money writes live in route handlers, not
  here.
- **`app/api/razorpay/create-order/route.ts`** (new, nodejs): auth → validate plan
  → server-side amount → create Razorpay Order (key+secret server-only) → insert a
  PENDING subscription via the service role → return `{orderId,amount,currency,key}`
  (publishable key id only; secret never sent). Friendly 401/400/500/502; raw
  errors never leak.
- **`app/api/razorpay/verify/route.ts`** (new, nodejs): auth → require the 3
  checkout fields → **HMAC-SHA256 verify** `${order}|${payment}` with `timingSafeEqual`
  (length-guarded) → look up the pending sub by order id **AND** owner (no
  cross-owner activation) → **re-fetch the payment from Razorpay and bind it** to
  this order, the plan's server-side amount, and `status === "captured"` (M1, see
  decisions) → flip to active for the period (date-fns addMonths/addYears) → raise a
  `payment_received` notification (service role). Idempotent: an already-active sub
  returns `{ok:true}` with no duplicate notification. A bad signature, wrong amount,
  wrong order, or uncaptured payment NEVER activates (fail-closed).
- **`lib/razorpay-signature.ts`** (new, pure, server-safe): `expectedSignature()` +
  `verifyRazorpaySignature()` (constant-time, length-guarded) extracted from the
  verify route so the money-path crux is unit-testable in isolation. No secrets here.
- **`app/api/billing/renewal-reminders/route.ts`** (new, GET, `Bearer CRON_SECRET`,
  service role): active subs ending within 7 days get a `renewal_due` in-app
  notification, deduped per cycle (skip if one exists since period_end−8d). Copy
  names the date and says "no auto-charge". Added to **`vercel.json`** crons at
  `0 4 * * *`. WhatsApp renewal reminder is **deferred** (needs a separate BSP
  template) — in-app only for v1.
- **`lib/razorpay-checkout.ts`** (new, `"use client"`): `loadRazorpayScript()`
  (lazy, once, never rejects) + `openRazorpayCheckout()` with narrow typed options
  (no `any`).
- **`app/paywall/page.tsx`** (new, server component, **top-level route** outside
  `(tabs)` ⇒ no bottom nav): auth gate (→ `/login?next=/paywall`), already-Pro ⇒ a
  calm "You're on Pro" card (not a confusing bounce), else compute `testMode` from
  the server-only key and render the client. Only `testMode` crosses to the client.
- **`components/billing/PaywallClient.tsx`** (new, `"use client"`): annual-default
  segmented toggle (hand-built), price card with a sage "Save 17%" pill, Pro
  feature list (sage Lucide Check), sticky 52px ink CTA. Flow: create-order → load
  script → open Razorpay → verify → `/today?upgraded=1`; typed friendly errors,
  CTA disabled while busy, test-mode banner.
- **`components/billing/UpgradeModal.tsx`** (new, `"use client"`): hand-built
  centered modal (ink/40 backdrop, Tailwind only), "See Pro plans" → `/paywall`.
  Wired into **`QuickAddForm`** `onError`: a `QuotaExceeded` AppError opens it.
- **Upsell wiring**: `components/whatsapp/WhatsappScreen.tsx` `onUpgrade` and
  `components/ocr/FromScreenshot.tsx` capped stage now route to `/paywall`
  (the OCR capped stage adds a "See Pro plans" CTA; manual fallback kept).
  `app/(tabs)/settings/page.tsx` adds a "StayDocs Pro" row (amber Crown) → `/paywall`.
- **`lib/database.types.ts`**: added `PlanType`/`SubStatus`, the `subscriptions`
  Row/Insert/Update types, and the two enums (`current_user_is_pro` was already declared).

### Key decisions
- **No webhook** for v1. Activation is the synchronous checkout `handler` →
  `/api/razorpay/verify`. To compensate for the missing webhook, verify does NOT
  trust the signature alone: after the HMAC check it **re-fetches the payment**
  (`razorpay.payments.fetch`) and requires `order_id` + `amount` (= the plan's
  server-side paise) + `status === "captured"` to match before granting Pro (M1
  from review). So a valid signature on an unsettled/short/foreign payment can't
  activate. A Razorpay webhook is still the usual belt-and-braces for dropped
  callbacks — a follow-up.
- Booking cap counts by `created_at` within the IST month (one count per real
  create) rather than maintaining a counter table — simplest correct thing.
- Pro check is the same `current_user_is_pro()` everywhere (OCR, booking cap, room
  cap, WhatsApp, paywall) — one source of truth, absent⇒free.

### Gates
- `npx tsc --noEmit` — 0 errors.
- `npm run lint` — no warnings or errors.
- `npm run audit:tokens` — all hex within the 23-token palette (`#1F1D1B` ink for
  the Razorpay checkout theme is allow-listed).
- `npm test` — **189 passed, 1 skipped** (was 165; +24 across `razorpay-signature`,
  `billing`, `pro` — HMAC formula/tamper/length-guard, paise mapping, the cap
  predicates incl. "31st booking blocked").
- `npm run build` — succeeds; `/paywall`, both razorpay routes, and the renewal
  cron all present.

### Review (reviewer + lead, money path line-by-line)
- **No BLOCKER/HIGH.** Confirmed: can't self-grant Pro (SELECT-only RLS, no write
  grant), HMAC correct + a mismatch can't reach activation, amount server-derived,
  secret never sent, idempotent + owner-scoped. **M1 hardened** (verify-time
  captured-amount re-check, above). **L1 hardened** (nullable `plan` now fails closed
  instead of defaulting to monthly).

### Notes / gaps (accepted for v1)
- **Migration is print-only** — `0003_billing.sql` must be applied by hand in the
  Supabase SQL editor before Pro works end to end.
- **Webhook skipped** (see decisions; M1 capture re-check compensates).
- **WhatsApp renewal reminder deferred** — needs a separately-approved BSP template;
  v1 sends only the in-app `renewal_due` notification.
- **No standalone add-room screen yet** — onboarding is the only room-creation path,
  so the room cap is enforced only there. When an add-room flow lands, it must reuse
  `roomCapReached` + `currentUserIsPro`.
- **Abandoned-checkout pending rows accumulate** (review M2) — each create-order
  inserts a `pending` row; they never grant Pro (`current_user_is_pro` needs
  `active` + future `period_end`) but nothing expires them. Add a `pending`→`expired`
  sweep later. Low priority.
- **Booking cap month boundary is naive IST** (review L2) — `created_at` compared
  against a no-offset `yyyy-MM-01T00:00:00`; ±5.5h skew, harmless for a soft cap.
- **Plan switch leaves two active rows** (review L4) — upgrading mid-period doesn't
  expire the old row; gating stays correct (`exists`/most-recent), only billing
  history is affected.
- **Service-role table privileges** rely on Supabase defaults (same as
  `notifications`/`sync_conflicts`) — verify on first real apply of 0003.

---

## Phase 8 — WhatsApp auto-summary (2026-06-06)

> StayDocs now sends each property's staff a daily WhatsApp summary — who's
> checking in/out today, with payments — from one StayDocs Business number via a
> BSP (02-TRD §5 sender model). The owner controls on/off, send time, and
> recipients, and sees a LIVE preview that is byte-for-byte what gets delivered
> (one body builder feeds both). It's a Pro feature: free users see the preview +
> an upsell. The daily cron builds each body, sends per recipient with retry ×2,
> logs every attempt, and raises a `whatsapp_failed` notification on any failure —
> one bad recipient never crashes the run, and a re-run never double-sends.

### What changed
- **`supabase/migrations/0005_whatsapp.sql`** (new, print-only): `whatsapp_recipients`
  (+ unique `(property_id, phone_e164)`), `whatsapp_settings` (one row/property: on-off
  + send time), `whatsapp_log` (+ partial unique `(property, phone, send_date) where
  status='sent'` so a re-run skips an already-delivered recipient). Owner-scoped RLS via
  `owns_property()`; `whatsapp_log` INSERT is **server-only** (no grant for `authenticated`;
  written by the service role) — the cron path, docs/05 §8. Named 0005 because the planned
  0004_ocr_whatsapp was already split (OCR shipped as `0004_ocr_usage`).
- **`lib/whatsapp.ts`** (new, pure, client+server-safe — one source of truth): `buildSummaryBody`
  (header `{n} check-ins · {m} check-outs today` + a `bookingLine` per arrival then departure,
  quiet-day fallback), `summaryVariables` (the 3 BSP vars `[property, date, body]`),
  `renderFullMessage` (rebuilds the approved `WA_TEMPLATE` locally so the preview == sent),
  `normalizePhoneE164`/`isValidE164` (strict Indian +91), `sendTimeOptions`/`toSendTimeValue`,
  demo constants. No guest phone/email ever enters the body.
- **`lib/whatsapp-bsp.ts`** (new, **SERVER ONLY**): the ONLY place `BSP_API_KEY` /
  `BSP_TEMPLATE_ID` / `BSP_API_URL` are read. `sendWhatsAppTemplate` posts the canonical
  WhatsApp template-message shape (name + ordered body params, Bearer key, 15s timeout);
  throws on misconfig/non-2xx; `extractMessageId` reads the varied BSP response shapes.
- **`lib/whatsapp-send.ts`** (new, server orchestrator, mirrors `lib/ical/sync.ts`): pure
  `planSummaries` (only enabled + ≥1 active recipient → skips disabled/empty), `sendWithRetry`
  (×2 with exponential backoff, injectable sleep), `executeSummaryPlan` (send → log every
  attempt → ONE `whatsapp_failed` notification per property that failed; never throws —
  persistence behind an injectable `SummarySink` so the failure/retry/notify path is unit-tested
  with no DB), `supabaseSink` (the real service-role sink; skips a recipient already logged
  `sent` today), `loadSummaryData` (impure read), `sendDailySummaries` (load → plan → execute).
- **`lib/actions/whatsapp.ts`** (new, `"use server"`): `setWhatsappEnabled` (Pro re-checked
  server-side via `current_user_is_pro()` — absent⇒free⇒upsell, like OCR), `setWhatsappSendTime`,
  `addWhatsappRecipient` (validates the number), `setWhatsappRecipientActive`, `removeWhatsappRecipient`.
  All return a serializable result, never throw; RLS scopes every write to the owner's property.
- **`lib/hooks/useWhatsapp.ts`** (new): Pro status + property + settings + recipients + TODAY's
  relevant bookings (same columns the cron reads) for the preview. Demo mode returns a not-Pro
  state with the demo bookings so the sales preview still renders (Flow E).
- **`app/api/whatsapp/send-summaries/route.ts`** (new, nodejs, `Bearer CRON_SECRET`,
  service-role client). **`vercel.json`**: cron `30 2 * * *` = 02:30 UTC = 08:00 IST (daily, Hobby-OK).
- **UI** (`components/whatsapp/`): `WhatsappScreen` (container — staged toggle+time saved together
  via Save; recipients apply immediately; flash), `WhatsappPanel` (presentational — Pro→controls,
  free/demo→`ProUpsell`; hand-built Toggle), `SummaryPreview` (renders `renderFullMessage`).
  `app/(tabs)/settings/whatsapp/page.tsx`; Settings adds the WA row; `BottomNav` hides the nav on
  `/settings/whatsapp`.
- **`lib/database.types.ts`**: added the 3 whatsapp tables (`current_user_is_pro` was already declared).
- **Tests** (+26): `whatsapp.test.ts` (exact line/header format, breakfast, pending clamp, quiet day,
  preview==sent via `renderFullMessage`, phone normalisation, send-time options), `whatsapp-send.test.ts`
  (`planSummaries` skips disabled/empty; `sendWithRetry` 1/2/3-attempt cases + backoff sleeps;
  `executeSummaryPlan` logs sent / forced-failure logs+retries+notifies / already-sent skip /
  one bad recipient doesn't stop others), `WhatsappPanel.test.tsx` (free→upsell, Pro→controls,
  preview renders).

### Key decisions
| Decision | Reason |
|----------|--------|
| One pure `buildSummaryBody`/`summaryVariables` feeds BOTH the preview and the cron | "Preview matches sent" is true by construction, not by duplicated formatting (03-APP-FLOW Flow D) |
| `renderFullMessage` rebuilds the approved template locally | The recipient sees template+vars; the preview shows the identical text without calling the BSP |
| Orchestrator split: pure `planSummaries` + `sendWithRetry` + `executeSummaryPlan(sink)` | Skip-logic, retry/backoff, and log/notify are each unit-tested with a fake sink + stub sender — no live DB or BSP (mirrors the iCal `planImport`/`syncChannel` split) |
| BSP key isolated to `lib/whatsapp-bsp.ts` (server-only), reached only via the orchestrator + route | Reviewer-provable: no `"use client"` file imports it, so the key can't enter the client bundle (02-TRD §8) |
| Pro-gated at the action (re-checked) AND hidden in the UI | Never trust the client; the cron trusts only `enabled`, which only a Pro can set true |
| Partial unique `whatsapp_log (property, phone, date) where status='sent'` + `alreadySent` skip | A re-run (or a double cron) never double-sends or double-bills (₹/message); failed rows can retry tomorrow |
| One `whatsapp_failed` notification per property per run (not per recipient) | Surfaces the problem without spamming the owner when several numbers fail |
| Single daily cron at 08:00 IST sends all enabled properties | Per-property `send_time_local` is stored (and shown) but v1 fires once; bucketed times need Vercel Pro (02-TRD §5) |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean ·
  `npm test` — **165 passed / 1 skipped** (the OCR opt-in real-scan; +26 new) ·
  `npm run build` — succeeds (`/api/whatsapp/send-summaries` dynamic; `/settings/whatsapp` renders;
  pre-existing Edge `process.version` warning from `@supabase/ssr` in middleware only).
- **Reviewer**: BSP key read only in the server-only BSP module (grep-confirmed, not imported by any
  client file); feature Pro-gated in the UI and re-checked in `setWhatsappEnabled`; `whatsapp_log`
  INSERT server-only (no `authenticated` grant).
- **Tester (pure)**: forced BSP failure → 3 attempts, one `failed` log, one notification; success →
  `sent` log; disabled/empty properties skipped; already-sent recipient skipped.

### Owner action (before this works live)
- Paste **`supabase/migrations/0005_whatsapp.sql`** into the Supabase SQL editor.
- 2–3 days early: register the StayDocs number with a BSP (AiSensy/Interakt/WATI) and get ONE
  Utility template approved with `{{1}}`=property, `{{2}}`=date, `{{3}}`=multi-line body (02-TRD §5).
- Add env (server-only, never committed): **`BSP_API_URL`**, **`BSP_API_KEY`**, **`BSP_TEMPLATE_ID`**
  (optional `BSP_TEMPLATE_LANG`, default `en`), and ensure **`CRON_SECRET`** + **`SUPABASE_SERVICE_ROLE_KEY`** are set.
- The toggle stays off / everyone sees the upsell until the billing migration (0003) ships
  `current_user_is_pro()` — same Pro-detection no-op as OCR. To smoke-test before billing, flip a
  `whatsapp_settings.enabled` row + add a recipient in SQL, then `GET /api/whatsapp/send-summaries`
  with `Authorization: Bearer <CRON_SECRET>`.

### Next phase
Billing/paywall (`0003_billing_notifs.sql` + Razorpay + PAY) so the Pro gate (OCR cap + WhatsApp
toggle) goes live; Notifications drawer (NOTE) reading `notifications` (now incl. `whatsapp_failed`).

---

## Phase 7 — Two-way iCal sync (import + export) (2026-06-06)

> StayDocs now syncs both directions with the OTAs over iCal feeds only — no paid
> channel manager, no OTA API keys. IMPORT pulls Airbnb/Booking/Agoda/MMT bookings
> onto the calendar (idempotent on the OTA UID); an overlap that the exclusion
> constraint forbids is captured as a `sync_conflicts` row + a `sync_error`
> notification, never dropped or crashed. EXPORT serves a public, tokenized,
> PII-free `…/export/<token>.ics` feed (`SUMMARY:Unavailable` only) that OTAs pull
> to block your dates. Handles per-room AND room-type listings, with echo
> prevention so a booking never bounces back to its origin OTA.

### What changed
- **`supabase/migrations/0002_channels.sql`** (new, print-only): `channels` (incl. a
  per-channel `export_token` for the echo-safe feed; `room_mapping` jsonb =
  `{mode, room_ids}`), `sync_conflicts` (+ partial unique index on `(channel_id,
  incoming_uid) where status='open'` so re-syncs don't pile up duplicates),
  `notifications` (defined here because import raises one; 0003 re-declares with
  `if not exists`). Owner-scoped RLS via `owns_property()`; `sync_conflicts` /
  `notifications` are **server-insert only** (written by the service role).
- **`lib/ical/channels.ts`** (new, pure, client+server-safe): `OTA_TYPES`/`OTA_META`
  (labels, muted dot tokens, per-OTA import + export step guides), `EXPORT_LATENCY_NOTE`
  (the honest 1–4h caveat), `parseRoomMapping`/`buildRoomMapping` (camelCase in
  memory ↔ snake_case `room_ids` in jsonb), `channelSyncState`, `syncedAgo`.
- **`lib/ical/export.ts`** (new, pure): **privacy is structural** — every function takes
  only occupancy facts (id + dates + source), never a guest field; the only SUMMARY
  emitted is the literal "Unavailable". `roomOccupancy` (per-booking + per-block
  VEVENTs, stable `booking-{id}` / `block-{id}` UIDs), `roomTypeOccupancy` (a night
  is busy only when ALL N rooms are full → merged ranges, `unavail-{date}` UIDs),
  `buildICalFeed` (RFC-5545: CRLF, 75-octet folding, `DTSTART;VALUE=DATE`).
- **`lib/ical/import.ts`** (new, pure): `planImport(events, existing, mapping, channelType)`
  → `{inserts, updates, skips, conflicts}` with NO I/O. Idempotent (keyed UID match →
  skip / update), room-type **distribution** (places an arrival in any free room of
  the set; conflict only when all N full), `reservationKey` = `channelType:uid`.
- **`lib/ical/parse.ts`** (new, SERVER ONLY): node-ical wrapper. `icalDateToYMD` reads
  **local** Y/M/D for `dateOnly` dates (node-ical builds VALUE=DATE as local midnight);
  `fetchAndParseFeed` (15s timeout, 5 MB cap, validates `BEGIN:VCALENDAR`).
- **`lib/ical/sync.ts`** (new, SERVER ONLY): `syncChannel` fetches → plans → executes with
  the **service-role** client (insert/update imported bookings tagged with the channel
  source; `captureConflict` writes one `sync_conflicts` row + one `sync_error`
  notification per new clash); stamps `last_synced_at` / `sync_error`. `syncAllChannels`
  = the cron path. Never throws — a feed failure is recorded on the channel.
- **`lib/supabase.ts`**: added `getServiceRoleClient()` (reads `SUPABASE_SERVICE_ROLE_KEY`,
  server-only, RLS-bypassing — for cron writes + the public export read).
- **`lib/actions/channels.ts`** (new, `"use server"`): `connectChannel` (validates, checks
  room ownership via RLS, inserts, runs first sync), `syncChannelNow`, `setChannelAutoSync`,
  `disconnectChannel`, `rotateChannelExportToken`, `rotateRoomExportToken` — all return a
  serializable `ChannelActionResult`, never throw.
- **Routes**: `app/api/ical/export/[token]/route.ts` (PUBLIC, nodejs, resolves a channel
  OR room token, selects occupancy-only columns, `text/calendar`, 5-min CDN cache);
  `app/api/ical/sync/route.ts` (owner "sync now"); `app/api/ical/sync-all/route.ts`
  (cron, `Authorization: Bearer ${CRON_SECRET}`).
- **UI** (`components/channels/`): `ChannelsScreen` (CS1 — conflicts → connected sites →
  per-room export links, demo soft-state), `ConnectChannelFlow` (pick OTA → paste link →
  map to one room or a room type → test & connect), `ChannelCard` (status, auto-sync
  toggle, sync now, echo-safe paste link, disconnect, rotate), `ExportLinkCard` (copy +
  guides + latency note + rotate), `SyncConflictCard`, `SourceDot`. Hook
  `lib/hooks/useChannels.ts`. Wired at `app/(tabs)/settings/channels/page.tsx`; Settings
  links to it; `BottomNav` hides the nav on `/settings/channels` (a sub-screen).
- **`next.config.js`**: `serverComponentsExternalPackages: ["node-ical"]` (bundling node-ical
  crashes the build with `o.BigInt is not a function`). **`vercel.json`**: cron
  `0 3 * * *` (daily on Hobby; every-30-min needs Vercel Pro — 02-TRD §5B). **`middleware.ts`**:
  excludes `/api/ical/export` from the matcher (public, must stay fast + cacheable).
- **`lib/database.types.ts`**: added `channels`, `sync_conflicts`, `notifications`.
- **Tests**: `__tests__/ical-export.test.ts` (PII gate: feed never carries a guest name
  even when handed one; valid VEVENT/VALUE=DATE/UIDs; echo exclusion; room-type blocks
  only when all N full) + `__tests__/ical-import.test.ts` (overlap → conflict with blocker
  id; idempotent re-sync skip; date-move update; room-type distribution; helpers). 17 new.

### Key decisions
| Decision | Reason |
|----------|--------|
| Import is a **pure planner** (`planImport`) + a thin executor (`syncChannel`) | The conflict/idempotency/distribution logic is fully unit-tested without a live DB; the DB exclusion constraint is the final race guard, mapped to a `sync_conflicts` capture |
| Export builders take **occupancy-only** shapes (no guest fields) and the route selects only occupancy columns | PII can't reach the public feed even by accident — provable by the reviewer and asserted in tests |
| Per-**channel** `export_token` (not only the room token) | Echo prevention + room-type aggregation need to know which OTA the feed is for; the room's generic `ical_export_token` stays for simple per-room sharing |
| `room_mapping = {mode, room_ids}`; single room forced to `"room"` | One jsonb handles both per-room (1 room) and room-type (N rooms) listings |
| Service-role client for all sync writes | Cron has no user session, and `sync_conflicts`/`notifications` are server-insert only (docs/05 §8) |
| One open `sync_conflicts` per `(channel, uid)` + alert only on a NEW row | A daily re-sync must not duplicate rows or re-spam the owner |
| `node-ical` externalized + isolated to the import path | Bundling breaks the build; export uses a hand-written generator with zero deps |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npm run build` — succeeds (all 3 iCal routes + `/settings/channels`;
  pre-existing Edge `process.version` warning from `@supabase/ssr` in middleware only) ·
  `npm run audit:tokens` — clean · `npm test` — **139 passed / 1 skipped** (17 new).
- **Reviewer (PII)**: export route selects occupancy columns only; `export.ts` references no
  guest field; test proves the feed omits a name/phone/amount even when supplied.
- **Tester (overlap)**: `planImport` of an overlapping event yields a `conflict` (not drop/crash)
  carrying the blocking booking id; `syncChannel.captureConflict` turns that into a
  `sync_conflicts` row + a `sync_error` notification.

### Owner action (before this works live)
- Paste **`supabase/migrations/0002_channels.sql`** into the Supabase SQL editor.
- Add env: **`SUPABASE_SERVICE_ROLE_KEY`** (server-only) and **`CRON_SECRET`** in `.env.local` + Vercel.
- Import on Vercel **Hobby** runs daily; export needs no cron (OTAs pull it). Every-30-min import = Pro.

### Next phase
WhatsApp daily summary (F-D) + `0004` WhatsApp tables; Razorpay paywall (PAY) + `0003` billing/notifs;
Notifications drawer (NOTE) reading the `notifications` table this phase added.

---

## Phase 6 — Functional OCR (2026-06-06)

> "From screenshot" now actually reads a booking. A compressed image goes to one
> server route that holds the vision key, meters free usage, and returns a typed
> result; the review screen prefills the same conflict-checked booking form. A
> blocked save (cap) or an unreadable image never errors — it upsells or drops to
> manual entry.

### What changed
- **`lib/ocr.ts`** (new, client+server-safe): the pure core + one source of truth.
  `ocrResultSchema` (zod), `parseOcrResult` (types strict, values lenient — a malformed
  date is dropped in mapping, not thrown), `isResultUsable`, `isOcrCapped`/`FREE_OCR_CAP`,
  `currentOcrMonth`, `withinRateLimit`, `shouldCountScan` (only successful reads meter →
  retry-safe), `lowConfidenceFields`/`lowConfidenceFieldKeys` (< 0.7), `normalizeSource`,
  `ocrToBookingPrefill`, `demoOcrResult`, and the `OcrScanResponse` union.
- **`lib/ocr-vision.ts`** (new, SERVER ONLY): Gemini 2.0 Flash by cost (02-TRD §1) via REST
  (no SDK dep), `responseMimeType: application/json`, `temperature: 0`. Reads `OCR_API_KEY`
  here and nowhere else; imported only by the route. Throws on any transport/parse problem.
- **`app/api/ocr/scan/route.ts`** (new, `runtime nodejs`): auth → per-user rate limit (1/5s,
  in-memory) → **cap check BEFORE the vision call** (free user at cap → soft `{status:"capped"}`,
  never an error) → vision → `parseOcrResult` → soft `failed` on any problem (no meter) →
  `increment_ocr_usage()` only on a usable read. Pro detected via `current_user_is_pro()` rpc,
  defaulting to free if the billing migration is absent.
- **`lib/image.ts`** (new, client): canvas compress to ≤1600px long edge, JPEG 0.7, → base64
  (02-TRD §4/§6 — never ship raw screenshots). **`lib/hooks/useOcrScan.ts`**: compress + POST;
  demo mode short-circuits to `demoOcrResult()` with no network (02-TRD §7).
- **`components/forms/QuickAddForm.tsx`**: generalised with optional `prefill` / `lowConfidence`
  (amber dots) / `roomHint` (fuzzy room match) / `allSources` / `expandDetails` / `submitLabel`,
  and a new **Total amount** field. One form + one Layer-2/3 conflict path now backs Quick Add,
  OCR review, and manual fallback. **`Input`/`Select`** gained a `flag` prop (shared `FieldFlag`).
- **`components/ocr/FromScreenshot.tsx`** + **`app/(tabs)/bookings/from-screenshot/page.tsx`** (new):
  O1a capture (upload + clipboard-paste listener + supported-source chips), O1b reading (preview +
  skeleton, "~10s"), O1c review (prefilled, amber-flagged, Save → conflict path, Discard), plus the
  cap upsell and the failure → manual fallback. Bottom nav is already hidden here (the Phase-5
  `/bookings/<id>` regex covers `/bookings/from-screenshot`).
- **`components/sheets/AddBookingSheet.tsx`**: "From screenshot" tile enabled → pushes the OCR route.
- **`supabase/migrations/0004_ocr_usage.sql`** (new, print-only): `ocr_usage` (owner_id, month,
  scan_count) + RLS (owner-scoped) + `increment_ocr_usage()` (atomic upsert-increment, SECURITY
  DEFINER scoped to `auth.uid()`). **`lib/database.types.ts`**: `ocr_usage` table + the two rpc fns.
- **`__tests__/ocr.test.ts`** (new, +15): validate+map a mock read, the 11th scan capped (Pro skips),
  low-confidence boundary (0.7 ok / 0.69 flagged), failure → manual, retry-no-double-count, rate
  limit, helpers; plus one **opt-in real scan** (runs only when `OCR_API_KEY` is set, else skipped).

### Key decisions
| Decision | Reason |
|----------|--------|
| Gemini 2.0 Flash, called via REST | Cheapest of the two TRD options; REST keeps zero new deps; structured-output mode returns JSON |
| Cap checked **before** the vision call; meter **after** a usable read | Don't spend on a capped user; a failed/unreadable scan is free, so a retry never double-counts (02-TRD §7) |
| `parseOcrResult`: strict types, lenient values + `isResultUsable` | A non-object or wrong-typed field fails → manual fallback; a partial-but-real read still prefills; one malformed date doesn't bin the whole read |
| Generalise `QuickAddForm` instead of a second review form | One conflict-checked save path for Quick Add, OCR review, and manual fallback — no duplicated Layer-1 logic |
| `increment_ocr_usage()` rpc, not a PostgREST upsert | PostgREST can't do `scan_count = scan_count + 1`; the SQL function is atomic and owner-scoped |
| In-memory per-user rate limit | Best-effort per instance — enough to "stop accidental loops" (02-TRD §4) without Redis in v1 |

### Env (owner adds to `.env.local` + Vercel — server-only, never committed)
- `OCR_API_KEY` — the vision provider key (Google AI Studio for Gemini). Optional `OCR_MODEL` (default `gemini-2.0-flash`).

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean ·
  `npm test` — **122 passed / 1 skipped** (the real-scan test; runs with `OCR_API_KEY`) ·
  `npm run build` — succeeds (`/api/ocr/scan` dynamic; `/bookings/from-screenshot` renders).
- **Not run:** `0004_ocr_usage.sql` is print-only — owner pastes it into Supabase. Pro detection
  is a no-op (everyone free, cap applies) until the billing migration ships `current_user_is_pro()`.

### Next phase
Billing/paywall (`0003_billing_notifs.sql` + Razorpay + PAY) so the cap upsell has somewhere to go,
or WhatsApp (`whatsapp_*` tables + daily cron), or iCal channels (`0002_channels.sql` + import/export).

---

## Phase 5 — Bookings list + detail + edit (2026-06-05)

### What changed
- **`lib/bookings.ts`**: added `UpdateBookingInput = BookingInput & { id: string }` — shared by action, mutations hook, and edit form.
- **`lib/bookings-list.ts`** (untracked → complete): pure filter/sort/page logic. `BookingFilter` type, `BOOKING_FILTERS` const, `filterBookings` (5 chips, search, sort: upcoming=asc, others=desc), `pageBookings` (cumulative load-more, not a windowed slice).
- **`lib/hooks/useAllBookings.ts`** (untracked → complete): `useAllBookings` — ALL bookings (all statuses/dates) + rooms for B1/B2; real or demo via `demoLoadAll`.
- **`lib/hooks/useBookingMutations.ts`**: added `useUpdateBooking` (optimistic patch in both `active`+`lists`, excludes self from conflict); `useMarkPaid` (optimistic `paid=total` in lists); `useCancelBooking` updated to also mark `"cancelled"` in `lists` cache (not just remove from `active`). All three invalidate both caches on settle.
- **`lib/actions/bookings.ts`** + **`lib/demo-store.ts`**: `markBalancePaid`, `updateBooking`, `demoMarkPaid`, `demoUpdate`, `evaluateDemoUpdate`, `demoLoadAll` were already added in the previous session; confirmed complete.
- **`components/bookings/BookingCard.tsx`**: source dot (`ch-*` tokens), status pill (`sage-bg`/`amber-tint`/`brick-tint`), amount/balance row, tap → `/bookings/[id]`, pending opacity.
- **`components/bookings/BookingsList.tsx`**: B1 — sticky header, 5 filter chips (amber-tint active), search input, `BookingCard` list, load-more button, skeleton (6 cards), per-filter empty states.
- **`components/bookings/EditBookingForm.tsx`**: prefilled edit form via `useUpdateBooking`; excludes self from conflict check; all sources shown; conflict banner + availability line. Reused unchanged by both the (former) sheet and the new full-screen edit route.
- **`components/bookings/EditBookingScreen.tsx`** (new): full-screen B2→edit wrapper — loads via `useAllBookings`, back chevron → detail, renders `EditBookingForm`, `onSaved` → `router.push('/bookings/[id]')`; loading + not-found states.
- **`components/bookings/BookingDetail.tsx`**: B2 — back chevron, identity header + status pill, Stay card, Payment card (`Mark balance paid` CTA). **Action row = Edit / Share / Cancel** (`ActionTile`): Edit → `/bookings/[id]/edit`; Share via Web Share API with a clipboard-copy fallback (`shareSummary`, no PII beyond the booking); Cancel opens the inline confirm card. Once cancelled, only Share remains.
- **`app/(tabs)/bookings/page.tsx`**: replaced placeholder with `<BookingsList />`.
- **`app/(tabs)/bookings/[id]/page.tsx`**: thin wrapper → `<BookingDetail id={params.id} />`.
- **`app/(tabs)/bookings/[id]/edit/page.tsx`** (new): thin wrapper → `<EditBookingScreen id={params.id} />` (dynamic route `ƒ`).
- **`components/shell/BottomNav.tsx`**: hide the whole nav + FAB on any `/bookings/<id>[/edit]` sub-route (B2 "no bottom nav", 03-APP-FLOW §1); the list `/bookings` keeps it.
- **`components/bookings/BookingsList.tsx`**: past ~50 filtered rows, wrap each card in `content-visibility:auto` + `contain-intrinsic-size` — a no-dep stand-in for windowing at this scale.
- **`__tests__/bookings-list.test.ts`**: 13 tests — 5 filter chips, search (guest + room), sort order (asc/desc), `pageBookings` (first/last/short list).
- **`__tests__/demo-store.test.ts`**: +6 — mark-paid (sets paid=total; gone-booking no-throw), edit re-runs the conflict path excluding self (block onto an occupied slot → ConflictError naming the blocker; free-slot edit persists; same-dates self-edit doesn't self-conflict), cancel is a status change not a delete (row kept + status `cancelled`; active view drops it).

### Key decisions
| Decision | Reason |
|----------|--------|
| `UpdateBookingInput` in `lib/bookings.ts` (not in `lib/actions/bookings.ts`) | Avoids importing types from a `"use server"` file into client code; actions + demo-store satisfy the shape via structural typing |
| `pageBookings` is cumulative, not a window | Reveals rows up to `(page+1)*pageSize`; all rows stay mounted; `contentVisibility` windows off-screen render cost; simplest design at 10–25 rooms scale |
| `useCancelBooking` marks `"cancelled"` in `lists` (not just removes from `active`) | B2 must show the updated status immediately after cancellation, without waiting for a refetch |
| `SOURCE_DOT` / `STATUS_PILL` maps defined per-component | Only used in `BookingCard` and `BookingDetail`; extracting to a shared module would be premature abstraction |
| "It will not be deleted" (not "won't") | Avoids `react/no-unescaped-entities` lint error on apostrophes in JSX |
| Edit is a dedicated `[id]/edit` route, not an in-place sheet | Matches the spec deliverable + commit name; B2's Edit/Share/Cancel row navigates over the tabs (like the detail screen) rather than stacking another modal. `EditBookingForm` is reused as-is — one form, one conflict path |
| Bottom nav hidden via a pathname check in `BottomNav` (`/^\/bookings\/[^/]+/`) | Keeps the detail + edit routes inside the `(tabs)` group (shared `QueryProvider` cache) while honouring B2 "no bottom nav"; cheaper than a parallel route group / nested layout |
| Share = Web Share API with a clipboard fallback | PWA-native on phones; on desktop it copies a plain summary. No UI lib, no new dep |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean · `npm test` — **107/107** (9 test files) · `npm run build` — succeeds (`/bookings/[id]` + `/bookings/[id]/edit` dynamic; pre-existing Edge `process.version` warning from `@supabase/ssr` in middleware only)

### Next phase
Settings (S1) + WhatsApp summary UI (WA), OR iCal channels (CH + `0002_channels.sql`), OR Razorpay paywall (PAY). Owner to decide priority.

---

## Phase 4 — Calendar + blocking (2026-06-05)

> The owner-facing availability view. Rooms get a month calendar; the owner taps
> or drags dates to block them or set a price, and a blocked date flows straight
> into the same availability math a booking does — so Quick Add stops offering a
> blocked room. Three-layer guarantee unchanged; this adds the owner's own holds.

### What changed
- **`lib/calendar.ts`** — the pure calendar engine (no I/O, no React). `resolveCellState`
  maps a day to exactly one of the 9 validated states (04-UIUX-BRIEF §6) with a documented
  priority (booking > selection > blocked > today > past > available); `datesInRange`
  (the multi-drag range, order-independent), `buildMonths` (Monday-aligned month grids),
  `mondayIndex`, `nightsByDate` (each booked night → its booking), `isSelectable`.
- **`lib/availability.ts`** — `isRangeBlocked` (a blocked night `d` blocks a stay when
  `checkIn ≤ d < checkOut`, half-open) and `getAvailableRooms` gained an optional
  `blockedByRoom` map, so a blocked date counts as unavailable exactly like a booking.
- **`lib/bookings.ts`** — `DayOverride` type, `overrides` added to `BookingsData`,
  `blockedDatesByRoom`, and the `OverrideInput` / `OverrideResult` contracts (multi-date
  block/unblock + price; serializable result, never thrown across the boundary).
- **`lib/actions/overrides.ts`** (`"use server"`) — `setDayOverrides`: read-modify-write
  upsert of `day_overrides` (so a price edit doesn't wipe a block and vice-versa), deletes a
  fully-cleared (room,date) row, RLS-gated via `owns_room`. Returns an `OverrideResult`.
- **`lib/demo-store.ts`** — `overrides` in the store (seeds one blocked Garden night so the
  demo shows the state); `demoSetOverrides` + pure `applyDemoOverrides`; `demoLoad` returns
  today-forward overrides; back-compat read for sessions that predate `overrides`.
- **React Query**: `lib/hooks/useDayOverrides.ts` (`useSetDayOverride` — optimistic, rolls back
  on reject, demo writes sessionStorage); `lib/hooks/optimistic.ts` gained pure
  `applyOverrideOptimistic`; `useBookingsData` now fetches `day_overrides` (date ≥ today).
- **FAB control**: `components/shell/FabVisibility.tsx` (context + `useHideFab`); wired through
  `app/(tabs)/layout.tsx` so the calendar can hide the bottom-nav FAB while the ActionPanel is open.
- **Calendar UI**: `components/calendar/CalendarCell.tsx` (the 9 states, 44×72, today = sage ring,
  selected/range = ink, blocked = dashed + ban), `CalendarList.tsx` (C1: room cards, 7-day strip,
  booked/Available chip, next check-in), `RoomCalendar.tsx` (C2 client: 6-month grid, sticky
  M-T-W-T-F-S-S strip, tap + pointer multi-drag selection, ScrollToToday FAB, Esc/backdrop clears),
  `ActionPanel.tsx` (block/unblock toggle + price input). Pages: `app/(tabs)/calendar/page.tsx`
  (C1) and `app/(tabs)/calendar/[roomId]/page.tsx` (C2, thin server wrapper → client).
- **Quick Add wired** (`components/forms/QuickAddForm.tsx`) — blocked rooms drop out of the
  dropdown; a blocked selection disables Save with "You blocked these dates for this room."
- **Tests** (+50; 88 total): `__tests__/calendar.test.ts` (9 states, range math, month builder,
  nights map), `blocking.test.ts` (block predicate, blocked excluded from `getAvailableRooms`,
  demo block persists → room unavailable, unblock frees it, price doesn't block, pure transforms),
  `CalendarCell.test.tsx` (all 9 states render; today sage ring never red/amber; selected ink;
  blocked dashed), `RoomCalendar.test.tsx` (pointer multi-drag selects a 3-night range; a tap = 1).

### Key decisions
| Decision | Reason |
|----------|--------|
| A block is its own `DayOverride`, not a pseudo-booking | Blocks have no guest; threading a blocked-dates map into `getAvailableRooms` keeps one availability authority without polluting `BookingLike` |
| `resolveCellState` priority: booking > selection > blocked > today > past > available | A stay can never be blocked over; while selecting, the ink fill must read as "acting"; today's ring is a landmark but a real block/stay still wins |
| Override action is read-modify-write, not a blind upsert | A price edit must not clear an existing block (PostgREST upsert only touches columns in the body, but RMW also lets us delete a fully-cleared row — matching the demo store exactly) |
| Pointer drag via per-cell `onPointerDown`/`onPointerEnter` **plus** a grid-level `elementFromPoint` fallback on `pointermove` | `pointerenter` doesn't fire mid-drag on touch; the fallback covers real fingers while the per-cell handlers keep it testable in jsdom |
| Selection threshold = "crossed ≥1 cell" (not a pixel delta) | Exactly the brief's rule; a down+up on one cell stays a 1-date tap, entering another cell makes it a range |
| FAB hidden via a context (`useHideFab`) wrapping page + nav in the layout | The ActionPanel and the nav are siblings; a shared client context is cleaner than a window event and keeps the layout a server component |
| `overrides` made a **required** field of `BookingsData` | Type-safety over optional `?? []` everywhere; the one existing literal (optimistic.test) got `overrides: []` |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean ·
  `npm test` — **88/88** · `npm run build` — succeeds (`/calendar` static, `/calendar/[roomId]`
  dynamic; pre-existing Edge `process.version` warning from `@supabase/ssr` in middleware only).
- **Tooling note:** vitest 4 on vite 8 uses Rolldown/Oxc, which honours tsconfig `jsx: preserve`
  and can't transform `.tsx`. Fixed with `oxc: { jsx: { runtime: "automatic", importSource: "react" } }`
  in `vitest.config.ts` (no new deps).

### Next phase
Owner pastes nothing new (the `day_overrides` table shipped in `0001_core.sql`). Booking detail
(B2: mark-paid / edit / cancel) + Bookings list (B1), then `0002_channels.sql` (F7 iCal sync) where
the export feed unions non-cancelled bookings + blocked `day_overrides` for the room.

---

## Phase 3 — Hero booking + conflict engine (2026-06-05)

> The product. After this phase a human cannot create an overlapping booking from
> the phone. (No "Phase 2" entry — the app shell that the hero flow needs was
> built here rather than as a separate phase.)

### What changed
- **`lib/availability.ts`** — the pure conflict engine. Half-open overlap
  (`rangesOverlap`: `aIn < bOut && aOut > bIn`), `findConflicts`,
  `getAvailableRooms`, `firstConflict`, and `isExclusionViolation`/`isUniqueViolation`
  (classify Postgres 23P01 / 23505). No I/O — the same authority in demo, Layer 1, Layer 2.
- **`lib/bookings.ts`** — shared client+server contracts: `bookingInputSchema` (zod,
  re-parsed on the server), `ActiveBooking`/`RoomRow`/`BookingsData`, the serializable
  `BookingActionResult`, `conflictResult`/`conflictCopy`, and `BookingConflictError` +
  `unwrapBookingResult` (server returns a result; client reconstructs a typed error).
- **`lib/actions/bookings.ts`** (`"use server"`) — `createBooking` / `updateBooking` /
  `cancelBooking`. Layer 2 re-check before write; map the Layer-3 exclusion violation to
  the same `ConflictError`; `client_id` idempotent replay (F8). Cancel = status change.
- **`lib/demo-store.ts`** — sessionStorage demo data seeded relative to today; `demoCreate`
  runs the *same* `findConflicts` so the conflict block works with no server, and never throws.
- **React Query**: `components/providers/QueryProvider.tsx`, `lib/hooks/useBookingsData.ts`
  (rooms + non-cancelled current bookings; real or demo), `lib/hooks/useBookingMutations.ts`
  (optimistic create/cancel with rollback on conflict), `lib/hooks/optimistic.ts` (pure cache
  transforms, unit-tested), `lib/hooks/keys.ts`.
- **App shell**: `app/(tabs)/layout.tsx` (QueryProvider + nav, `pb-nav`),
  `components/shell/BottomNav.tsx` (h-nav 88px, active tab amber, **ink FAB**),
  `components/sheets/Sheet.tsx` (hand-built bottom sheet), `components/sheets/AddBookingSheet.tsx`
  (Flow A tiles → Quick Add; OCR/Channel disabled).
- **Quick Add** (`components/forms/QuickAddForm.tsx`) — guest+room+dates required;
  available-only room dropdown; live Layer-1 line (sage "Available" / brick "Booked — conflicts
  with {guest}"); Save disabled on conflict. `components/forms/ConflictBanner.tsx` (3 actions),
  `components/ui/Select.tsx` (styled native select).
- **Today (T1)**: `components/today/TodayView.tsx` + `app/(tabs)/today/page.tsx` — real/demo
  data, skeleton, stats, arrivals/departures, source dots, optimistic "Saving…" rows.
- **`lib/utils.ts`** — added `addDays`.
- **Tests**: `__tests__/availability.test.ts`, `optimistic.test.ts`, `demo-store.test.ts`
  (29 new). **`supabase/tests/0002_concurrent_double_booking.test.sql`** — print-only, two-session
  proof that 23P01 fires under a real race.

### Key decisions
| Decision | Reason |
|----------|--------|
| Server actions **return** `BookingActionResult`, never throw across the boundary | Next redacts thrown errors in prod; the client rebuilds `BookingConflictError` via `unwrapBookingResult` so optimistic rollback + the banner work |
| Layer 2 is a SELECT pre-check; **Layer 3 (the exclusion constraint) is the real race guarantee** | A SELECT-then-INSERT is inherently TOCTOU; a single INSERT is its own transaction and the gist exclusion check is atomic. Layer 2 just gives a fast, friendly error + the blocker's details |
| Pure conflict math takes data as args (not a store) | Same `findConflicts` is the authority in demo (no server), Layer 1, and Layer 2 — one source of truth, fully unit-tested |
| Optimistic row id == `client_id` | Lines up with the server's idempotent replay (F8); sheet closes on success so the id is never reused |
| `getAvailableRooms` drives the dropdown; Save disabled on `hasConflict` | Conflicts are usually avoided *before* they happen (Flow A); the banner is the safety net |
| Rooms + bookings fetched separately, joined in JS | The hand-written `Database` type declares no relationships, so an embedded `rooms(name)` select wouldn't type-check |
| Bottom-nav active tab = amber, FAB = ink | 04-UIUX-BRIEF roles (amber = active nav; FAB is ink, never amber) |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean ·
  `npm test` — **38/38** · `npm run build` — succeeds (pre-existing Edge `process.version`
  warning from `@supabase/ssr` in middleware only).
- DB concurrency proof is **print-only** SQL (vitest has no Postgres) — run `0002_…test.sql`
  in two SQL-editor sessions; expect Session B to fail with SQLSTATE 23P01.

### Next phase
Booking detail (B2: mark-paid / edit / cancel UI) and Bookings list (B1); Calendar (C1/C2)
with `day_overrides` block dates joined into the conflict check; then `0002_channels.sql` (F7).

---

## Phase 1 — Auth + core schema (2026-06-05)

### What changed
- **`supabase/migrations/0001_core.sql`** (print-only — owner pastes into Supabase): `btree_gist` + `pgcrypto`; `booking_status`/`booking_source` enums; `properties`, `rooms` (incl. `ical_export_token`), `bookings` (incl. `client_id`, generated `during` daterange) + the **`no_double_booking`** exclusion constraint `exclude using gist (room_id =, during &&) where status <> 'cancelled'`; `day_overrides`; indexes; `updated_at` trigger; owner-scoped RLS on all 4 tables via `owns_property()` / `owns_room()` SECURITY DEFINER helpers.
- **`supabase/tests/0001_no_double_booking.test.sql`** (print-only): inserts two overlapping bookings in one room, asserts the 2nd fails with SQLSTATE 23P01; also checks a cancelled overlap and an adjacent stay are allowed; self-cleans.
- **`lib/database.types.ts`**: hand-written `Database` type for the 0001 tables.
- **`lib/supabase.ts`**: browser singleton + per-request server client (`@supabase/ssr`); `getCurrentUser`, `signIn`, `signUp` (→ `{user, session, needsEmailConfirmation}`), `signOut`. `next/headers` imported lazily so the module stays browser-safe.
- **`lib/errors.ts`**: typed `ConflictError`/`QuotaExceeded`/`AuthError`/`NetworkError`/`ServerError` + `mapAuthError`.
- **`lib/demo-mode.ts`**: `setDemoMode`/`clearDemoMode`/`isDemoMode`/`useDemoMode` (`sd_demo` cookie + sessionStorage).
- **`middleware.ts`**: refreshes the session; redirects unauthenticated users off `/today,/calendar,/bookings,/settings,/onboarding` → `/login`; `sd_demo=1` bypasses.
- **`components/ui/Button.tsx`** (ink/sage/secondary/ghost/destructive, h-input, rounded-pill, font-semibold, loading spinner) + **`components/ui/Input.tsx`** (h-input, rounded-pill, label/error, password eye toggle).
- **Auth screens**: `app/(auth)/{login,signup,onboarding}/page.tsx` + `components/auth/{LoginForm,SignupForm,OnboardingForm}.tsx` (react-hook-form + zod); onboarding writes via `app/(auth)/onboarding/actions.ts` server action.
- **Placeholders**: `app/(tabs)/{today,calendar,bookings,settings}/page.tsx`; Today shows the demo banner (`components/shell/DemoBanner.tsx`).

### Key decisions
| Decision | Reason |
|----------|--------|
| `lib/supabase.ts` single file, `next/headers` via dynamic `import()` | Spec asked for one file with both clients; lazy import keeps it importable from Client Components |
| Onboarding routing: login checks for a property, sends to `/onboarding` or `/today` | 03-APP-FLOW top-level map (logged in + no property → Onboarding) |
| `/onboarding` added to the protected matcher | It writes the property; needs a real session |
| `DEMO_COOKIE` string inlined in `middleware.ts` | Avoid bundling `lib/demo-mode`'s React hooks into the edge runtime |
| Number fields use `valueAsNumber` + plain `z.number()` (no `z.coerce`) | Keeps zod input == output so `zodResolver` types line up |

### Gates passed
- `npx tsc --noEmit` — 0 errors · `npx next lint` — clean · `npm run audit:tokens` — clean · `npm test` — 9/9.
- SQL **not** run — printed to chat for the owner to paste into Supabase.

### Next phase
Owner pastes `0001_core.sql`, turns OFF email confirmation, creates a test user, runs `0001_no_double_booking.test.sql` (expect PASS), verifies login → onboarding → /today. Then: app shell (88px nav + ink FAB) or `0002_channels.sql`.

---

## Phase 0 — Project Initialisation (2026-06-05)

### What changed
- **Scaffold**: Next.js 14.2.35 + React 18 + TypeScript strict, merged into project root from a temp `scaffold-tmp/` folder (needed because `create-next-app .` refuses non-empty dirs).
- **`tailwind.config.ts`**: all 23 design tokens as named Tailwind colors, design heights (`h-nav` 88px / `h-topbar` 56px / `h-cta` 52px / `h-input` 48px), radii (cell 6 / pill 10 / card 14 / sheet 20), `font-inter`.
- **`app/globals.css`**: 23 CSS variables + `bg-canvas` body.
- **`app/layout.tsx`**: Inter 400/500/600 via `next/font/google`, `themeColor #FBF9F6`.
- **`app/page.tsx`**: `redirect("/today")`.
- **`lib/tokens.ts`**: all 23 tokens as typed `const` + `TOKEN_HEXES` array.
- **`lib/utils.ts`**: `cn()`, `formatINR()` (Indian grouping + compact ₹3K/₹3.4K/₹2.5L), `nightsBetween()`, `todayIST()`, `formatDateIN()`, `getGreeting()` — all IST via `Intl`, no extra deps.
- **`scripts/audit-tokens.mjs`**: scans `app/` + `components/` for off-palette hex values; `exit 1` if any found. Wired as `audit:tokens`.
- **`next.config.js`** (CJS): next-pwa disabled in dev, enabled in prod.
- **`vitest.config.ts`** + `vitest.setup.ts` + `__tests__/utils.test.ts`: 9 tests covering `formatINR` and `nightsBetween`.
- **`.gitignore`**: added next-pwa SW artifacts (`sw.js`, `workbox-*.js`, `fallback-*.js`).
- **`.prettierrc.json`**: `prettier-plugin-tailwindcss`.
- **Folder structure created**: `app/(auth)`, `app/(tabs)`, `app/api`, `components/{shell,ui,calendar,forms,sheets,auth,notifications}`, `lib`, `supabase/migrations`, `scripts`, `design-reference`, `__tests__`.

### Key decisions
| Decision | Reason |
|----------|--------|
| Pinned **Next.js 14** (not `@latest` = 15) | TRD §1: "Next.js 14 … do not change without explicit approval" |
| `next.config.js` is **CommonJS** (`.js` not `.mjs`) | `next-pwa@5.6.0` is a CJS plugin — ESM config breaks it |
| `next-pwa@5.6.0` (not v6 beta) | Stable, confirmed working with Next 14 |
| `lucide-react@1.17.0` is legitimate | Version numbering moved to 1.x in mid-2026; homepage `lucide.dev` confirms |
| `zod@4.x`, `vitest@4.x` installed | These are the current releases in this environment |
| `audit:tokens` normalises `#abc` → `#AABBCC` | Catches 3-digit shorthand too |
| Stray `Staydocs app/` folder left untouched | Obsidian vault — only `Welcome.md` + `.obsidian`, no code |
| Geist font files deleted | Inter is the design system font; Geist was create-next-app default |

### Gates passed
- `npm run dev` — Ready in 2.2s, Next.js 14.2.35, `[PWA] disabled`, `GET /` → 307 `/today`
- `npm run audit:tokens` — clean (audit correctly caught 4 off-palette hexes in scaffold default template before it was replaced)
- `npm test` — 9/9 passing

### Next phase
Supabase migrations (`0001_core.sql` through `0004_ocr_whatsapp.sql`) with `btree_gist` exclusion constraint — **or** app shell (bottom nav 88 px + FAB + route groups). Owner to decide order.
