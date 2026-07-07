# 10 — StayDocs Business Model (context document)

**Date:** 4 July 2026 · Owner: Hari · Status: current source of truth for pricing, tiers, COGS, and monetization decisions. Council-reviewed (`council-quick-2026-07-04.md`, 3/3 advisor convergence). FX basis ₹95.22/USD.

---

## 1. What StayDocs is (and is not)

A mobile-first PWA **property management system** for small Indian hospitality — the owner's promise is "never give the same room to two guests; every booking on one screen." OTA sync is a feature of the PMS, not the product's identity. StayDocs is NOT a channel manager and does not compete on OTA breadth or sync SLAs; it competes on front-desk speed, the hard double-booking guarantee, and being usable by a 50-year-old non-technical owner.

## 2. Customer

- **ICP:** owner/manager of a 10–25 room hotel, homestay, or guesthouse in coastal/hill India (Gokarna, Goa, Coorg). Smartphone-first, WhatsApp-native, price-sensitive, not technical.
- **Expansion profile:** the same owner with 2–3 small guesthouses (common in the geography) — this is Max's real buyer.
- **Buying trigger:** a double-booking disaster or the daily pain of a paper register + four OTA apps. 60–70% of their bookings are direct/walk-in/call — bookings StayDocs fully controls.
- **Current traction (be honest with yourself):** 1 real paying-intent owner (2 properties), ~10 signups, most abandoned at onboarding; 4–5 demo-validated pilot properties in Gokarna. Every pricing number below is a hypothesis until pilots pay.

## 3. Product ladder (the sync ladder is the monetization spine)

Two sync engines, one shared bookings table, one method per OTA per property (code-enforced):

| Engine | Latency | COGS | Tier role |
|---|---|---|---|
| **Calendar link** (iCal) | ~30 min import / 1–24 h OTA-side export | ~₹0 | Free hook + Pro workhorse |
| **Instant sync** (Channex middleware) | Seconds, both directions | ₹95–285/property/mo (quote pending) + ₹12,400/mo flat | The paid differentiator — the ladder sells **speed** |

## 4. Plans (FINAL, council-reviewed 4 Jul 2026)

| | Free | **Pro ₹399/mo · ₹3,990/yr** | **Max ₹999/mo · ₹9,990/yr** |
|---|---|---|---|
| Properties | 1 | 2 | 5 |
| Rooms | 5 | 25/property | 25/property, 100 total |
| Calendar-link channels | 1 | Unlimited | Unlimited |
| Instant-sync properties | 0 | 1 | 3 (+₹149/mo each extra) |
| Bookings | 30/mo | Unlimited | Unlimited |
| OCR screenshot import | 10/mo | Unlimited | Unlimited |
| WhatsApp daily staff summary | — | ✓ | ✓ all properties |
| Conflict prevention | ✓ | ✓ | ✓ |

Reasoning locked in: Pro at 25 rooms because the ICP is 10–25 rooms — a lower cap prices out the top half of the target market and protects zero cost. Max sells multi-property + 3× instant sync, not room count. Room caps cost nothing; the only real COGS driver is instant-sync property count, so that is the metered unit.

**Open pricing question (decide before building the paywall):** prior pricing work said ₹299; current instruction and code say ₹399. At ₹299, Channex-flat break-even moves 31 → 41 subs and per-user margin thins. Recommendation: hold ₹399 and let pilot conversion falsify it — but decide explicitly.

## 5. Trial & free policy (FINAL)

- **No instant sync on Free** — a connected property bills forever; free users would be permanently COGS-negative.
- **No self-serve 14-day trial** — Razorpay one-time orders cannot auto-convert; setup consumes days 1–6 of 14; expiry leaves half-connected OTA state, and an owner who *believes* rooms are synced when they aren't is the exact disaster the product promises to prevent. In a word-of-mouth market, one trial-caused double-booking is terminal.
- **What replaces the trial:** Free/Pro calendar link is the try-before-instant experience (₹0 COGS), and instant sync is **paid-only with founder-installed concierge onboarding** — at this scale personal setup is the real de-risking mechanism. Optional sales lever at founder discretion (not a product feature): first-month satisfaction guarantee.

## 6. Unit economics

**Per-user variable COGS (monthly, estimates to firm up with the Channex quote):**

| | Pro (1 instant-sync property) | Max (3 instant-sync properties) |
|---|---|---|
| Channex per-property (est. ₹95–285, mid ₹145) | ₹145 | ₹435 |
| WhatsApp utility messages (staff summary) | ₹10–30 | ₹30–90 |
| OCR (vision API, ₹1–2/scan) | ₹20–50 typical | ₹20–50 |
| **Contribution margin** | **≈ ₹175–225 on ₹399 (~45–56%)** | **≈ ₹425–515 on ₹999 (~43–52%)** |

**Fixed monthly stack (at full production):** Channex WhiteLabel ₹12,400 + Vercel Pro ₹1,900 + BSP platform fee ₹1,000–2,500 + Supabase/Sentry/PostHog ≈ ₹0–2,400 → **≈ ₹15,300–19,200/mo**.

**Break-even honestly stated:** ~31 Pro subs cover the Channex flat fee on revenue alone; **~70–95 Pro-equivalents cover the full fixed stack out of contribution margin** (Max users count ~2× Pro). With manual renewal (no auto-charge) at a realistic 60–70% monthly renewal rate, sustained-payer targets are ~1.4× those numbers. This is why the phasing below exists.

**Cost-activation gates (the sequencing that keeps burn near zero):**
1. Channex staging is free — the entire build and certification costs ₹0/month.
2. Production Channex (the ₹12,400/mo clock) starts **only after ≥5 pilot properties have prepaid** for instant sync.
3. BSP flat fee starts only when WhatsApp summaries launch to paying users.
4. Vercel Pro (₹1,900) starts now — it is what makes "calendar link updates every 30 minutes" true.

## 7. Feature decisions on the record

- **Auto review-asking (Max):** NOT building this quarter. OTAs already send review requests for OTA guests; OTA numbers are masked; the residual use case is consent-gated marketing-category WhatsApp (~₹0.8/msg) to direct/walk-in guests — unvalidated, off-mission, for a tier with zero customers. Manual validation first: founder personally sends Google-review asks for one pilot's direct guests for a month; build only if owners raise it unprompted. If ever built: Max-only, direct/walk-in guests only, explicit opt-in, Google-review link.
- **Channel manager for 10+ OTAs, dynamic pricing, public booking page, guest payments:** out of scope, unchanged from the V1 scope decisions.

## 8. Go-to-market

- **Motion:** founder-led, referral-driven, geographically concentrated (Gokarna → Goa/Coorg). Demo mode is the sales tool; the walk-in/conflict flow leads every demo, never feature names.
- **Copy discipline:** outcome words only — "never double-book," "all your bookings on one screen," "calendar link (updates every 30 minutes)," "instant sync (updates in seconds)." Never: channel, iCal, OCR, API, Channex, PWA.
- **Concierge onboarding as strategy, not stopgap:** founder sets up rooms, calendars, and instant-sync mapping personally for every early paying property. This is simultaneously the trial-replacement, the churn defense, and the referral generator.
- **Immediate validation play (council "do this first"):** WhatsApp all five pilots a one-page price card at ₹399 and ask for payment — five yes/no answers by Friday is the validation.

## 9. Risks, ranked

1. **Onboarding abandonment** (~8 of 10 signups) — kills everything upstream of pricing; fix before scaling any acquisition.
2. **Manual-renewal churn** — no auto-charge means renewal is a monthly re-sale; reminders (in-app + WhatsApp) are revenue infrastructure, not polish.
3. **Channex fixed fee vs traction** — mitigated by gate 6.2 (prepaid pilots before production).
4. **Per-property quote risk** — if Channex quotes >₹200/property/mo: raise Max to ₹1,199 or cut included instant-sync to 2; if even Pro-with-1 is unprofitable, instant sync moves Max-only. All limits live in `lib/tiers.ts` (one-line changes).
5. **Concentration/reputation risk** — tiny word-of-mouth market; one production double-booking in front of a guest outweighs any feature. The three-layer guarantee stays untouchable.
6. **MMT dependency** — instant sync for MMT/Goibibo requires each property's direct MMT contract; until then MMT rides the calendar link or manual entry. Set expectations in sales copy.

## 10. What would change this model

Channex quote lands >₹285/property (re-tier per §9.4) · pilots refuse ₹399 but accept ₹299 (reprice, break-even 41) · pilots don't pay at all (stop at CX5, ₹0 burn, revisit product not price) · multi-property demand doesn't materialize (collapse Max into a Pro add-on) · Razorpay subscriptions/auto-charge ever adopted (revisit trial policy — the no-trial logic is downstream of no-auto-convert).
