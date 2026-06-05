# StayDocs — Build Log

Newest entry at top. Each entry written by the swarm at phase completion.
Agents: search Ruflo memory for `phase-log` tag before starting a phase.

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
