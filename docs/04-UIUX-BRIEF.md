# 04 — UI/UX Design Brief

**Product:** StayDocs v1.0 · **Date:** 2 June 2026

The design system from your validated demo, **corrected** (token count, naming, spacing) and extended with splash + skeleton specs. The "Design system" half of this doc should be copied into the project `CLAUDE.md` so Claude Code reads it every session.

---

## 1. Design principles
1. **Calm, not flashy.** Warm off-white canvas, muted channel colors, one accent. It should feel trustworthy to a 50-year-old hotel owner, not like a startup toy.
2. **Front-desk speed.** Big tap targets, minimal required fields, numeric keypads for money, available-only choices to avoid errors.
3. **Outcome words, never jargon** in UI copy. "All your bookings," "this room is taken," "daily summary" — never "channel," "iCal," "OCR," "PWA."
4. **Every load has a skeleton; every action has feedback.**

## 2. Color tokens — **23 values** (the source of truth)

> Correction from the old plan: there are **23** tokens, not "22." The success-background is named **`sage-bg`** everywhere (the reference file's `sage-success-bg` is the same hex — standardize on `sage-bg`). The token-audit script's allowlist must contain all 23.

```
canvas         #FBF9F6     surface        #FFFFFF     surface-muted  #F4F1EC
hairline       #EBE8E3     past-fill      #ECEAE6     beige          #FBEEE0
sage-tint      #D9EADD     sage           #4A7C59     sage-bg        #EDF2EE
amber          #C7923A     amber-tint     #FFF4E3     amber-border   #E8C78A
brick          #B04A3F     brick-tint     #F6EDEC
ink            #1F1D1B     ink-2          #6B6560     ink-3          #A8A39C
ch-airbnb      #C26660     ch-booking     #1E3D6B     ch-agoda       #D19238
ch-mmt         #7A4A8A     ch-direct      #3D9960     ch-manual      #8A8580
```
Wire all 23 into `tailwind.config.ts` `theme.extend.colors`. No Material tokens (`bg-primary`, `text-on-surface`, etc.). A build-failing `audit:tokens` script rejects any hex not in this list.

**Roles:** Amber = primary brand (active nav tab + pill, pending status, save-badge). Sage = secondary (today ring, confirmed status, sage CTAs, **"Available" indicator**). Ink = primary CTAs, FAB, selected cell, primary text. Brick = destructive, cancelled, errors, **conflict warnings**, unread dot. Channel colors = source dots/stripes (muted versions only — never `#FF5A5F` / `#003580`).

## 3. Typography
- **Inter only.** Weights 400 / 500 / 600. **Never 700, never `font-bold`, never italic.**
- Sentence case. No emoji in product copy. No exclamation marks.
- INR: `₹1,00,000` (Indian grouping). Compact `₹3K`, `₹3.4K`. Use `Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',maximumFractionDigits:0})`.

## 4. Spacing, radius, sizing (corrected)

> Correction: the old "spacing scale" banned 14 while the build used `padding 14`, `h-52`, `h-44` everywhere — a contradiction. Resolution: adopt one explicit scale that includes the values actually used, and have the token-audit check spacing too (optional) so the rule is real.

- **Spacing scale (px):** 4, 8, 12, 14, 16, 20, 24, 32, 40, 48.
- **Control heights:** inputs/buttons 48; primary sticky CTA 52; nav 88; top bar 56.
- **Radius:** calendar cells 6 · inputs/pills 10 · cards 14 · sheets 20 (top only) · circular 999.
- **Icons:** Lucide, strokeWidth 1.75.

## 5. Bottom nav & FAB (exact)
- 88px tall (`h-[88px]`, never `h-20`). White, top corners radius 20, hairline top, soft top shadow.
- 4 tabs + raised center FAB. Active tab = amber icon+label inside an amber-tint rounded-12 pill; Calendar icon **filled** amber when active. Inactive = ink-3.
- FAB = 56×56 circle, **ink** fill (never amber), raised 12px, 3px canvas border, white Lucide Plus. Hidden when a sheet/panel is open or on detail/settings sub-routes.

## 6. Calendar cell — 9 states (44×72, radius 6)
Past-blank · Past-booked (channel stripe 40%, no strikethrough) · Empty spacer · Available (white + hairline, price shown) · Upcoming-booked (beige, strikethrough numeral, channel stripe + avatar) · Today (sage-tint + 2px sage ring — never red, never amber) · Selected (ink fill, white text) · Multi-drag selected (same, 6px gaps, no connector) · Blocked-by-owner (surface-muted, dashed border, ban icon). These states are validated — keep them.

## 7. Splash screen (NEW)
- **Installed PWA launch:** manifest `background_color` + `theme_color` = `#FBF9F6`; 192/512 maskable icons from the StayDocs logo. iOS apple-touch-icon + launch styling.
- **In-app splash (first paint while session resolves):** centered StayDocs logo on canvas, a subtle 600ms fade, then route to Today/Login. No spinner; if auth check exceeds ~1.5s, show a thin sage progress bar. Splash must never block longer than necessary — resolve auth in parallel.

## 8. Skeleton system (NEW — required on every data screen)
- **Pattern:** surface-muted bars, radius 6, height matching the real element, subtle shimmer (sage-tint sweep, 1.2s, respects `prefers-reduced-motion`).
- **Per screen:** Today = greeting bar + 2 stat tiles + 3 booking-card skeletons. Bookings list = 6 card skeletons. Room calendar = month header + grid of cell skeletons. Booking detail = hero + 3 section-card skeletons. OCR reading = image preview + 4 staggered text bars.
- **Rule:** never show a blank screen or a bare spinner during a fetch. Skeleton in, content swaps in, no layout shift (reserve heights).

## 9. Conflict & status visuals
- **Conflict warning:** brick-tint banner + brick dot, names the conflicting guest + dates, with 3 actions. Tone: helpful, not alarming.
- **Status pills:** confirmed (sage-bg + sage), pending (amber-tint + amber), cancelled (brick-tint + brick), each with a 6px dot.
- **Availability line in Quick Add:** sage "Available" / brick "Booked — conflicts with {guest}."

## 10. Motion
- Sheets slide up 240ms ease-out; backdrop fade. Drawer slides from right. Toasts fade+rise, auto-dismiss 3s, swipe to clear.
- Optimistic items appear instantly; on rollback they fade out with a brief brick flash.
- All motion respects `prefers-reduced-motion` (cut to instant).

## 11. Accessibility
- Min tap target 44×44. Text contrast ≥ 4.5:1 (check ink-2/ink-3 on canvas — they pass; channel colors are decorative, never sole carriers of meaning).
- Every icon-only button has an `aria-label`. Forms have real `<label>`s. Focus states visible. Calendar cells reachable by keyboard with state announced.
- Errors announced via `aria-live`. Color is never the only signal (status pills also carry text).

## 12. Copy guidelines
Plain, warm, sentence case. Examples — Empty Today: "No arrivals today. Tap ＋ to add a booking." Conflict: "Room 101 is taken 12–14 June by Anil Kumar. Pick another room or change the dates." Cap hit: "You've used your 10 free scans this month. Go Pro for unlimited." WhatsApp: "Your staff get this every morning at 8:00 AM." Never: "Sync your iCal channels," "OCR failed (422)."
