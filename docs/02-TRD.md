# 02 — Technical Requirements Document (TRD)

**Product:** StayDocs v1.0 PWA · **Date:** 2 June 2026

This document tells Claude Code *how* to build what the PRD describes. Where the PRD says "never double-book," this says exactly how that's guaranteed.

---

## 1. Stack (do not change without explicit approval)

- **Framework:** Next.js 14 (App Router), TypeScript strict.
- **Styling:** Tailwind CSS only. No shadcn/ui, no Radix, no other UI library. Build components by hand.
- **Data/auth:** Supabase (Postgres + Auth + Row-Level Security + Realtime).
- **State/data-fetching:** React Server Components for reads where possible; **TanStack Query (React Query)** for client caches, optimistic updates, and retries.
- **Forms:** react-hook-form + zod.
- **Payments:** Razorpay (one-time Orders API; test mode in dev).
- **OCR:** server-side vision LLM (default: GPT-4o-mini *or* Gemini 2.0 Flash — pick by cost at build time) called only from a Next.js route handler.
- **WhatsApp:** a WhatsApp Business API provider (BSP) — default **AiSensy** (cheapest for SMB) or Interakt/WATI. Called only from server.
- **PWA:** next-pwa (Workbox) + web manifest.
- **Icons:** Lucide React, strokeWidth 1.75. No Material icons.
- **Dates:** date-fns + a fixed app timezone of **Asia/Kolkata (IST)** for all booking-night logic.
- **Monitoring:** Sentry (errors, PII-stripped) + PostHog (product analytics, IDs only, no names/phones/emails).
- **Hosting:** Vercel.

## 2. Architecture overview

```
[ PWA client ]
  React Server Components (reads)  +  React Query (client cache, optimistic writes)
        |  (server actions / route handlers — all writes & secrets here)
        v
[ Next.js server on Vercel ]
   /api/bookings/*      -> conflict-checked writes
   /api/ocr/scan        -> vision LLM (key server-side), usage-metered
   /api/whatsapp/send-summaries (cron, daily)  -> BSP API
   /api/ical/sync, /api/ical/sync-all (cron)   -> IMPORT OTA bookings
   /api/ical/export/[token].ics                -> EXPORT blocks to OTAs (public, tokenized)
   /api/razorpay/create-order, /verify, /webhook
        |
        v
[ Supabase Postgres ]  RLS on every table · btree_gist exclusion constraint (the double-booking guarantee)
```

All third-party secret keys (Supabase service role, Razorpay secret, OCR key, WhatsApp/BSP key) live **only** on the server. The client never sees them.

## 3. The conflict-prevention engine (the core of the product)

A "conflict" = two non-cancelled stays on the **same room** whose date ranges overlap, OR a stay overlapping an owner-**blocked** date. Overlap rule for nights (half-open interval `[check_in, check_out)`):

```
overlap  ⟺  new.check_in < existing.check_out  AND  new.check_out > existing.check_in
```

Enforced at **three layers** — all three are required:

**Layer 1 — Client (instant UX).** As the user picks room + dates in the booking form, query the already-loaded bookings/overrides for that room and show availability live. If it conflicts, disable Save and show which booking blocks it. This is feedback only — never trusted as authority.

**Layer 2 — Server (authority).** Every create/edit goes through a server action that re-checks availability inside a transaction before writing. Returns a typed `ConflictError` with the conflicting booking's details for the UI to render.

**Layer 3 — Database (the hard guarantee).** A Postgres **exclusion constraint** makes an overlapping insert physically impossible, even under a race between two staff devices saving the same instant:

```sql
create extension if not exists btree_gist;

alter table bookings add column during daterange
  generated always as (daterange(check_in, check_out, '[)')) stored;

alter table bookings add constraint no_double_booking
  exclude using gist (
    room_id with =,
    during with &&
  ) where (status <> 'cancelled');
```

Owner-blocked dates are enforced the same way (a check against `day_overrides` in Layer 2; optionally a second exclusion across a combined view). If the DB rejects a write, the server maps the constraint violation to the same friendly `ConflictError`. **This three-layer design is non-negotiable — it is the feature.**

Optimistic UI rule: show the booking immediately on save, but if Layer 2/3 rejects, roll back the optimistic row and surface the conflict. Never leave a phantom booking on screen.

## 4. OCR pipeline

1. **Client:** user uploads/pastes an image. **Compress/resize client-side** (max ~1600px long edge, JPEG ~0.7) before upload — cuts vision cost and bandwidth, speeds the scan.
2. **Route `/api/ocr/scan` (server):**
   - Auth required. **Check usage quota first** (see §metering). If a free user is at the cap — return `402`-style `{ capped: true }`, not an error.
   - Send the image to the vision LLM with a strict instruction to return **JSON only** matching a schema: `{ guest_name, check_in, check_out, room_hint, total_amount, source, confidence: { field: 0..1 } }`. Use the model's JSON/structured-output mode.
   - Validate the JSON with zod. If it fails, return a soft error so the UI falls back to manual entry — never crash.
   - Increment the user's `ocr_usage` count for the month.
3. **Client review screen:** pre-fill the booking form; fields with `confidence < 0.7` get an amber dot. User confirms — save through the **same conflict-checked** create path (§3).

**Metering:** count successful scans per `owner_id` per calendar month in an `ocr_usage` row. Free cap default = 10/month (configurable constant). Reset by comparing `month = date_trunc('month', now())`. Pro = unlimited (skip the check).

**Cost control:** image compression (above) + a hard per-request size limit + a per-user rate limit (e.g. max 1 scan / 5s) to stop accidental loops.

## 5. WhatsApp daily-summary pipeline

**Sender model:** **one StayDocs WhatsApp Business number** sends to every property's staff. Do **not** build per-hotel numbers in v1.

1. **BSP setup (one-time, manual):** register the StayDocs number with a BSP (AiSensy/Interakt/WATI), get it approved, and create one **approved Utility template**, e.g.:
   > `Good morning {{1}}. StayDocs summary for {{2}}:\n{{3}}\n— StayDocs`
   where `{{1}}` = property name, `{{2}}` = date, `{{3}}` = the generated multi-line body. WhatsApp permits a long multi-line value in a variable, so the per-day booking lines live in `{{3}}`.
2. **Body generation (`{{3}}`):** for each of today's relevant bookings, one block:
   > `• {guest_name} — {total_guests} guests — Room {room} — In {check_in} / Out {check_out} — Paid ₹{paid} / Pending ₹{pending}{ · Breakfast incl. if set}`
   Header line: `{n} check-ins · {m} check-outs today`.
3. **Cron `/api/whatsapp/send-summaries`:** runs **daily** (Vercel Hobby allows daily cron — this fits). For each property with the summary enabled and ≥1 recipient: build the body, call the BSP send API once per recipient with the template + variables, and **log every send** (success/failure, message id) to `whatsapp_log`. Authenticated by `Bearer CRON_SECRET`.
   - Default send time 8:00 AM IST. Note Vercel cron is **UTC**; schedule `30 2 * * *` (= 02:30 UTC = 08:00 IST). Per-property custom times in v1 can be approximated by bucketed cron runs or stored and checked at run time.
4. **Retries:** on BSP failure, retry up to 2× with backoff; if still failing, log and (optionally) raise an in-app notification to the owner. Never crash the cron for one bad recipient.
5. **Recipients & opt-in:** staff numbers are stored per property; the owner confirms they've added them. Utility messages to known business contacts are appropriate; respect WhatsApp opt-in norms and a one-time "you'll get a daily summary" first message.

**Cost note for the build:** utility messages ≈ ₹0.13–0.15 each (+GST), free inside an open 24h window; flat BSP platform fee is the main cost. Keep one template; don't fan out marketing messages.

## 5B. iCal two-way sync engine — import + export (the secondary core feature)

Goal: keep StayDocs and the OTAs (Airbnb, Booking.com, Agoda, MakeMyTrip) in sync **both directions**, using iCal feeds only — no paid channel manager, no OTA API keys. Library: `node-ical` for parsing; a small generator for export.

### Import (OTA → StayDocs)
- **`/api/ical/sync`** (per channel) + **`/api/ical/sync-all`** (cron, `Bearer CRON_SECRET`). Fetch the channel's iCal URL, parse VEVENTs, and **upsert bookings keyed on the iCal UID** (`channel_reservation_id`) so re-syncs are idempotent. Tag `source` = the channel; set `status='confirmed'`, update `channels.last_synced_at`, clear/record `channels.sync_error`.
- **Import conflict handling (critical):** the DB exclusion constraint forbids overlapping non-cancelled bookings, so an imported OTA booking that clashes with an existing StayDocs booking **cannot** be inserted as confirmed. On constraint violation during import, do **not** drop it and do **not** crash — write a row to **`sync_conflicts`** (channel, dates, conflicting booking id, raw event) and raise a `sync_error`-type notification: "An Airbnb booking for Room 101 (12–14 Jun) clashes with an existing booking — resolve manually." The owner decides which stays. This keeps the calendar truthful and never silently corrupts it.

### Export (StayDocs → OTA)
- **`/api/ical/export/[token].ics`** — a **public, unauthenticated, tokenized** route returning `Content-Type: text/calendar`. OTAs fetch it anonymously on their own schedule.
- Each room has its own unguessable `ical_export_token` (see schema). The feed contains one VEVENT per **non-cancelled booking** and per **owner block** on that room — the union of direct, walk-in, call, and imported-from-other-OTAs. Stable UIDs: `booking-{id}@staydocs.in`, `block-{id}@staydocs.in`. `DTSTART;VALUE=DATE` = check_in, `DTEND;VALUE=DATE` = check_out (half-open, matching OTA convention).
- **Privacy (mandatory):** `SUMMARY:Unavailable` only. **No guest name, phone, email, or amount** in the feed — the URL is shareable/unauthenticated, so it must carry zero PII.
- **Echo prevention:** when generating the feed a given OTA imports, **exclude events that were imported from that same OTA** (filter out events whose `source` = that channel) so a booking doesn't bounce back to its origin and duplicate. Simplest robust design: generate a per-channel export feed (token scoped to room + excluded-source). A single all-inclusive per-room feed also works because re-blocking the same dates is harmless — but the per-channel exclusion is cleaner; build that.
- Generate on the fly (cheap) with a short CDN cache (e.g. 5 min); no stored .ics needed.
- **Owner setup:** the app shows each room's export link with a copy button and step-by-step "paste into your Airbnb / Booking.com calendar import" helper (see App Flow). Token can be rotated on demand if a link leaks.

### The honest latency caveat (must reach the UI)
OTAs refresh imported iCal feeds on **their** schedule — typically every **1–4 hours**, occasionally up to 24h ([Airbnb cites ~3h](https://www.airbnb.com/help/article/99)). So export-based cross-OTA blocking is **near-real-time, not instant**: between a direct booking and the next OTA refresh, a cross-platform double-booking is still physically possible. StayDocs cannot remove this gap with iCal — only channel-manager APIs can, which are out of scope. **The product's instant, guaranteed protection covers your own/direct side (the conflict engine, §3); the OTA side is best-effort near-real-time.** Set this expectation in onboarding copy so an owner is never surprised.

### Cron note
`sync-all` every 30 min needs **Vercel Pro**; on Hobby run it **daily** (`0 3 * * *`). Export has no cron (OTAs pull it). This means on Hobby the *import* side also lags by up to a day until you upgrade — fine for pilots, upgrade when you take real money.

## 6. Performance & load management (hard requirements)

- **Targets:** Lighthouse PWA ≥ 90; first meaningful content on Today screen < 1.5s on a mid-range Android over 4G; interaction-to-paint feels instant via optimistic UI.
- **Code splitting:** route-level by default; lazy-load heavy/rare components (OCR review, DatePicker, NotificationDrawer, Razorpay checkout script).
- **Lists:** server-side **cursor pagination** (20/page) for bookings; **virtualize** any list that can exceed ~50 rows. Calendar renders only the visible month range + buffer.
- **Caching:** React Query with sane `staleTime`; Next.js route caching for reads; SWR-style revalidation on focus. Cache today's data for instant return.
- **Images:** always compress before upload (OCR); never ship raw screenshots over the wire.
- **Optimistic writes** for add/edit/cancel/mark-paid/block, with rollback on server rejection.
- **Offline:** see §6B — offline read **and** write are in scope for v1.

## 6B. Offline-first architecture (F8)

Goal: the front desk keeps working with no connection. v1 target = **single-device offline-first** (one reception device per property), which is the norm for 10–25 rooms.

**Reads (offline):**
- Service worker (Workbox via next-pwa): precache the app shell; runtime-cache GET data (today, bookings, calendar) with StaleWhileRevalidate; CacheFirst for fonts/icons; offline fallback page.
- Persist the TanStack Query cache to **IndexedDB** (`persistQueryClient`) so the last-known bookings/calendar render instantly on a cold offline launch.

**Writes (offline):**
- Use TanStack Query **mutations with a persisted offline queue** (or a small IndexedDB-backed outbox). On add/edit/cancel/mark-paid/block while offline: apply the change optimistically to the local cache, enqueue the mutation, show a per-row "pending sync" marker.
- On reconnect (online event / SW background sync), replay the queue **in order** against the server actions. Each replay runs the normal Layer-2/Layer-3 conflict checks.
- **Conflict at sync time:** if a queued booking now overlaps (e.g. an OTA import or another change landed first), the DB rejects it — instead of failing silently, write a `sync_conflicts` row + notification and mark that local item "needs attention." Reuse the F7 conflict-resolution UI. Never drop the user's entry; never corrupt the calendar.

**Forward-compatible schema (do this now, cheap):** every mutable row carries `client_id uuid` (client-generated, for idempotent replay + dedup), `updated_at timestamptz`, and an implicit "dirty until acked" state on the client. This means a later move to a full sync engine is a migration, not a rewrite.

**The honest guarantee boundary (must reach the UI):** the *instant* double-booking guarantee holds **online**. Offline, a booking is **provisional** until it syncs — conflicts are caught at sync, not at entry. Copy: "Saved offline — will sync when you're back online."

**Out of scope for v1 (the scale upgrade):** true **multi-device** real-time offline-first (two front-desk devices entering bookings simultaneously while offline) needs a real sync engine. Recommended when you reach that scale: **PowerSync** (Postgres↔SQLite, first-class offline support for Supabase, pluggable, conflict strategies, non-invasive — no schema rewrite). Do not build this for v1; the single-device queue above covers nearly every small property.

## 7. Error handling & resilience (hard requirements)

- **Error boundaries** around each route segment; a friendly fallback screen, not a white page.
- **Every network action** has three visible states: loading (skeleton/disabled), success (optimistic + toast), failure (toast + retry affordance).
- **Typed errors:** `ConflictError`, `QuotaExceeded`, `AuthError`, `NetworkError`, `ServerError` — each mapped to specific friendly copy. No raw stack traces or codes shown to users.
- **Idempotency:** iCal upserts keyed on the OTA UID; Razorpay verify keyed on order id; OCR scans not double-counted on client retry.
- **Retries with backoff** for sync, OCR, and WhatsApp server calls (max 2–3 attempts).
- **Form safety:** zod validation client + server; never trust client input on the server.
- **Demo mode** never calls the network for writes (sessionStorage only) and never throws.

## 8. Security & privacy

- **RLS on every table.** Owners access only their rows via `auth.uid()` chained through `properties.owner_id`. Notifications and WhatsApp logs are server-insert only.
- **Secrets server-only.** Service-role key, Razorpay secret + webhook secret, OCR key, BSP key never reach the client and are never committed (`.env*.local` gitignored).
- **PII discipline:** PostHog events carry IDs only — never guest names, phones, or emails. Sentry: `sendDefaultPii:false`, strip cookies + auth headers in `beforeSend`, no session replay. Guest phone/email are business data in Postgres under RLS, not analytics.
- **Rate limiting** on `/api/ocr/scan` and auth endpoints.
- **Data region:** Supabase project in **Mumbai (ap-south-1)**. Sentry region = **US or EU only** (Sentry has no India region) — pick US.

## 9. Payments (Razorpay) — correct architecture

- **Model:** one-time **Orders** (₹39,900 paise monthly / ₹3,99,000 paise annual). No Razorpay Subscriptions, no auto-renew. Paywall copy: "No auto-charge — we'll remind you to renew."
- **`/api/razorpay/create-order`** (auth): creates the order, writes a `pending` subscription row, returns `{orderId, amount, key}`.
- **`/api/razorpay/verify`** (auth): verifies the **checkout callback** signature = HMAC-SHA256(`orderId|paymentId`, `RAZORPAY_KEY_SECRET`); on success marks subscription active with period dates.
- **`/api/razorpay/webhook`** (separate route, **only if you enable webhooks**): verifies the **raw request body** with `RAZORPAY_WEBHOOK_SECRET` (a *different* secret) for events `payment.captured` / `payment.failed`. **Do not point the webhook at `/verify`.** For v1 you may skip webhooks entirely and rely on `/verify`; if so, do not configure a webhook or list `subscription.charged`.
- **Renewal:** since there's no auto-charge, schedule an in-app + WhatsApp reminder before `period_end`.

## 10. Config / environments
Env vars (all in `.env.local` + Vercel, server-only where noted): Supabase URL + anon + **service role (server)**; Razorpay key id + **secret (server)** + **webhook secret (server, if used)**; **OCR_API_KEY (server)**; **BSP_API_KEY + BSP_TEMPLATE_ID (server)**; `CRON_SECRET`; PostHog key + ingest host (`us.i.posthog.com`, not the dashboard URL); Sentry DSN + auth token (build-time). Vercel crons: WhatsApp summary `30 2 * * *` (daily, Hobby-OK); iCal sync-all `*/30 * * * *` **requires Vercel Pro** — on Hobby use `0 3 * * *` (daily) until upgraded.
