# StayDocs — Session Context Handoff

Paste this into a new chat to continue work with full context. Written 2 Jul 2026 after a long working session (code review, feature build, security audit, Next 15 upgrade, bug fixes). Everything below was verified against the live codebase, the running dev server, and the live Supabase project — not assumed.

---

## 1. What the app is

**StayDocs** — mobile-first PWA for small Indian property owners (10–25 room homestays/hotels) to manage every booking (direct, walk-in, call, OTA) in one place and **never double-book a room**. That guarantee IS the product. Calm, non-flashy UI aimed at a 50-year-old owner; UI copy uses outcome words, never jargon ("all your bookings", "this room is taken" — never "channel", "iCal", "OCR", "PWA").

Reference docs live in `/docs`: 01-PRD, 02-TRD, 03-APP-FLOW, 04-UIUX-BRIEF, 05-BACKEND-SCHEMA, BUILD_LOG. They are reference, not build prompts. `CLAUDE.md` at repo root carries the working rules and design tokens — read it every session.

## 2. Stack (current, post-upgrade — do not change without owner approval)

- **Next.js 15.5.20** (App Router, webpack) + **React 19.2.7** + TypeScript strict — upgraded this session from 14.2.35/React 18 to clear 15 security advisories; `npm audit` = **0 vulnerabilities**
- Tailwind only, **no UI libraries** (no shadcn/Radix/Material) — components hand-built in `components/ui`
- Supabase (hosted, project ref `nmxnxhmuwkrvklnwwniu`) via `@supabase/ssr`; TanStack Query v5 (+ persist-client); react-hook-form + zod **v4** (`@hookform/resolvers` 5.x); Razorpay (one-time Orders); next-pwa 5.6 (currently disabled in dev); Lucide icons (strokeWidth 1.75); date-fns (IST); Sentry + PostHog (IDs only, no guest PII); Vercel deploy target
- Node 22 on the dev machine (Windows 11), dev folder: `C:\Users\Harish gouda\Desktop\StayDocs App`

Next 15 specifics already migrated: `await cookies()` in `lib/supabase.ts`; `params` is a `Promise` in dynamic pages (`bookings/[id]`, `bookings/[id]/edit`, `calendar/[roomId]`) and the iCal export route; `serverExternalPackages: ["node-ical"]` (renamed from experimental — guards a node-ical bundling crash); `package.json` has `overrides` for `serialize-javascript` and `postcss`.

## 3. Design system (hard rules, from 04-UIUX-BRIEF / CLAUDE.md)

- **23 named color tokens only** (in `tailwind.config.ts`): canvas #FBF9F6, surface #FFFFFF, surface-muted #F4F1EC, hairline #EBE8E3, past-fill #ECEAE6, beige #FBEEE0, sage-tint #D9EADD, sage #4A7C59, sage-bg #EDF2EE, amber #C7923A, amber-tint #FFF4E3, amber-border #E8C78A, brick #B04A3F, brick-tint #F6EDEC, ink #1F1D1B, ink-2 #6B6560, ink-3 #A8A39C, ch-airbnb #C26660, ch-booking #1E3D6B, ch-agoda #D19238, ch-mmt #7A4A8A, ch-direct #3D9960, ch-manual #8A8580. Reject any hex outside this list.
- Roles: amber = brand/pending; sage = confirmed/available/today-ring; ink = primary CTAs + FAB (FAB is NEVER amber); brick = destructive/conflict/errors.
- Inter only, weights 400/500/600 — **never 700/font-bold, never italic**. Sentence case. No emoji, no exclamation marks in product copy.
- Spacing scale px: 4/8/12/14/16/20/24/32/40/48. Heights: inputs+buttons 48, sticky CTA 52, bottom nav 88 (`h-[88px]`, never h-20), top bar 56. Radius: calendar cells 6, inputs/pills 10, cards 14, sheet tops 20, circular 999.
- App column is centered `max-w-[440px]` — every fixed overlay must carry it.
- INR: `Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0})`, compact `₹3K`/`₹3.4K` (`formatINR` in `lib/utils.ts`).
- Every fetch gets a skeleton; every action gets loading/success/failure; typed errors (`ConflictError`, `QuotaExceeded`, `AuthError`, `NetworkError`, `ServerError`) map to friendly copy, never raw codes.

## 4. Architecture & core mechanics

- **Three-layer double-booking guarantee**: (1) client conflict math in `lib/availability.ts` (pure, half-open ranges `[check_in, check_out)`, lexicographic ISO string comparison); (2) server action re-check in `lib/actions/bookings.ts`; (3) Postgres `btree_gist` **exclusion constraint `no_double_booking`** on `bookings(room_id, during)` — verified live in Supabase. Same pure functions power all layers plus demo mode.
- **Demo mode** ("Try without signing in"): sessionStorage store (`lib/demo-store.ts`) + non-HttpOnly cookie `sd_demo` so middleware lets tabs through. Never touches Supabase. Demo mirrors server behavior (same result shapes, quotas, conflict checks). Demo bookings can be exported into a new account (Flow E).
- **Data flow**: `useBookingsData` (React Query, key `bookingKeys.active`) loads rooms + non-cancelled current bookings + day_overrides — one cache shared by Today, calendars, Quick Add conflict math. Mutations in `lib/hooks/useBookingMutations.ts` (optimistic, rollback on error) and `lib/hooks/useRoomMutations.ts`. Server actions return serializable results (`{ok:true,...} | {ok:false, kind, friendly}`) — never throw across the boundary; client rebuilds typed errors via `unwrapBookingResult`/`unwrapRoomResult`.
- **Offline (F8)**: outbox in `lib/offline/*`; offline saves are provisional, replayed on reconnect; `isOffline()`/`useOnlineStatus()` in `lib/offline/online.ts` (only explicit `navigator.onLine === false` counts as offline — Node 22 has a global navigator with no onLine; this caused a hydration bug, fixed).
- **Quotas (free plan)**: `lib/pro.ts` — `FREE_ROOM_LIMIT = 5` (raised from 2 this session), `FREE_BOOKING_LIMIT = 30`/month, OCR cap in `lib/ocr.ts`. Pro check = SQL `current_user_is_pro()`; any error ⇒ treated as free. QuotaExceeded opens the shared `UpgradeModal` → `/paywall` (Razorpay).
- **RLS everywhere**: 12 tables, all RLS-enabled, 16 owner-scoped policies (verified live). Helper SQL functions `owns_property()`, `owns_room()` (SECURITY DEFINER). Browser only ever gets the anon key; `SUPABASE_SERVICE_ROLE_KEY` used solely by `getServiceRoleClient()` for cron/iCal/notifications, never imported in client code.
- **Migrations**: `supabase/migrations/0001_core.sql … 0005_whatsapp.sql`, applied manually via the Supabase SQL editor (all five confirmed applied to the live DB). Tables: properties, rooms, bookings, day_overrides, channels, sync_conflicts, notifications, subscriptions, ocr_usage, whatsapp_recipients, whatsapp_settings, whatsapp_log.
- **API routes** (`app/api`): billing, health, ical (tokenized public .ics export — occupancy columns only, structurally no PII), ocr/scan (Gemini vision, key in `x-goog-api-key` header), razorpay create-order/verify (signature verified server-side), sync, whatsapp. Cron routes gated by `CRON_SECRET` bearer. Security headers (HSTS, nosniff, frame-ancestors, referrer-policy) in `next.config.js`.

## 5. Codebase map

```
app/(auth)          login, signup, onboarding (creates property+rooms, room cap enforced)
app/(tabs)          today / calendar (+[roomId]) / bookings (+[id], edit) / settings (+rooms, channels, whatsapp, profile, legal)
app/api             route handlers (see above)
components/         auth, billing, bookings, calendar (RoomCalendar, Timeline, ActionPanel, CalendarCell),
                    forms (QuickAddForm = the hero flow), notifications, ocr, settings (RoomsSettings new),
                    sheets (Sheet, BookingQuickAddSheet, NoteSheet), shell (nav, FAB, banners), today, ui (Button, Input, Select, Textarea)
lib/                availability.ts (pure conflict math), bookings.ts (schemas/types/results),
                    demo-store.ts, pro.ts, supabase.ts, utils.ts (IST dates, INR),
                    actions/ (bookings, overrides, rooms NEW), hooks/ (useBookingsData, mutations, keys, optimistic),
                    offline/, ical/, monitoring/
supabase/           migrations 0001–0005 + double-booking SQL tests
__tests__/          36 vitest files, ~330 tests, all passing (vitest + testing-library + jsdom)
.vscode/launch.json "dev: npm run dev" (F5), "setup: npm install", "Launch Chrome against localhost"
```

## 6. Build / run / test

- `npm run dev` → localhost:3000 (or F5 in VS Code, config "dev: npm run dev"). After dependency changes run the "setup: npm install" launch config.
- `npm test` (vitest run), `npm run lint`, `npm run build` (build has NOT been run since the Next 15 upgrade — do this before deploying), `npm run audit:tokens` checks hex usage against the 23 tokens.
- Env: `.env.local` has Supabase URL/anon/service-role, Razorpay pair, PostHog/Sentry. **Missing (intentionally, keys coming later): `OCR_API_KEY`, `BSP_*` (WhatsApp), `CRON_SECRET`** — OCR and WhatsApp summary won't work until set. `.env.example` documents everything.
- Test account: staysync01@gmail.com ("hari"), rooms D1/D2. Live DB also has a second owner (2 properties, 10 auth users total, ~8 abandoned onboarding).

## 7. What happened this session (all committed on `main`)

```
70949bf feat(calendar): redesign the selection drawer          ← new bottom-drawer UI (grab handle, ink hero action, price card)
2a31f73 fix(shell): SSR is online — Node 22 navigator has no onLine   ← /today hydration mismatch fixed
6a33b48 fix(forms): booking save — merge RHF refs               ← THE booking-save bug (see below)
0d48496 chore: Next 15 tsconfig auto-config, lockfile, launch task
b30d122 fix(security): Next 14.2.35→15.5.20, React 18→19; 0 audit findings
ac46a28 fix(security): patch transitive deps; deterministic property pick in createRoom
b86bbdf chore: drop agent-tooling junk (.swarm, .claude-flow, ruvector.db, .claude/skills …), gitignore them, dev launch config
1866576 feat(rooms): Settings → Rooms add/edit UI; FREE_ROOM_LIMIT 2→5 (demo + account modes, quota → UpgradeModal, tests)
a22f953 test: fix strict-mode mock cast in Timeline suite
538a703 feat(calendar): compact action bar + per-date availability hints in Quick Add
52de5fc fix(security): OCR API key moved from URL to x-goog-api-key header
```

Key root causes worth remembering:
- **Booking save bug** (user-visible: "Invalid input" on check-in, Save disabled, room showing selected but treated as empty): `{...register("x")} ref={localRef}` in QuickAddForm + EditBookingForm overwrote react-hook-form's ref → fields never registered → RHF ignored their events and submitted `undefined` (zod v4's default message for expected-string-received-undefined is "Invalid input"). Fix: destructure `const { ref: fieldRef, ...field } = register("x")` and compose both refs in a callback. jsdom tests masked this; it only broke in real browsers.
- **Hydration mismatch on /today**: Node 22's global `navigator` (no `onLine`) defeated the `typeof navigator === "undefined"` SSR guard → server rendered the offline banner. Guard is now `onLine !== false`.
- An earlier uncommitted "auto-switch to first available room" effect in QuickAddForm was **deliberately removed** — silently changing a user's room choice in a booking app is dangerous; the marked "— booked" option + disabled Save + conflict banner is the intended UX. Don't reintroduce it.
- Supabase audit: all migrations applied, RLS + policies + `no_double_booking` + `current_user_is_pro` verified live; Supabase Security Advisor: 0 issues. Booking save verified end-to-end in Chrome against live Supabase (test booking created then cancelled).

## 8. Known issues / pending work

1. **`npm run build` not yet run post-upgrade** — run once before deploying (single biggest unverified thing).
2. **next-pwa 5.6 is abandoned** — works today (PWA disabled in dev), but plan migration to `@serwist/next`. Its workbox chain is also the source of remaining (dev-time-only, non-exploitable) deprecation noise. Never run `npm audit fix --force` — it downgrades next-pwa to 2.x and breaks `next.config.js` ("withPWA is not a function"); this happened once and was restored.
3. TODO.md step 6 (`npm run build`) unticked; everything else in TODO.md is done and ticked.
4. OCR/WhatsApp env keys pending (owner will add).
5. Drawer redesign is slightly taller than the old compact bar — if it covers too many date cells on small phones, tighten the price section.
6. Dev-machine quirk: `.git/index` corrupted once (fixed); if git ever complains about index or a stale `index.lock`, delete `.git/index.lock` / rebuild index with `git reset`.
7. Vercel prod env vars must be set at deploy time (same names as `.env.local` + OCR/BSP/CRON).

## 9. Engineering rules to keep following (from CLAUDE.md)

Do exactly what's asked, prefer editing over creating files, keep files <500 lines, validate at boundaries, never commit secrets, no `Co-Authored-By` trailers, run tests after changes, three-layer guarantee is untouchable, RLS on every table, PostHog/Sentry get IDs only. Tests reference accessible names ("Book these dates", "Block these dates", "Add a note", "Price per night", "Clear selection") — keep them stable when changing UI.
