# Channex Pricing Quote — Analysis (12 Jul 2026)

Source: Evan Davies (founder, Channex) reply of 11 Jul 2026 to the StayDocs partnerships email. FX: ₹95.22/USD (docs/08 basis). WhatsApp COGS ₹30/property/mo carried from docs/08.

## 1. Verdict in one paragraph

You did not misunderstand — the quote really is ~3–7× the number the business plan was built on. docs/08 assumed ₹95–285 per property per month and set a decision gate at ₹200; the quote is **₹476–₹1,190 per property per month** depending on classification, plus **₹12,379/mo flat**. Under this quote the FINAL council tier structure (instant sync included in Pro ₹399, 3 properties in Max ₹999, +₹149 extras) **loses money on every single instant-sync property, in every scenario, including the best case**. The plan's own fallback branch now applies: instant sync cannot be an included feature — it must be repriced as its own paid unit, and the quote itself has obvious negotiation surface because Evan answered none of your four questions.

The build is NOT wasted: staging and certification are free, nothing in CX1–CX3 assumed a price, and every number was deliberately kept in `lib/billing.ts`/`lib/tiers.ts` as a one-line change.

## 2. What the quote actually says (decoded)

| Item | Quote (USD) | In ₹/mo | Notes |
|---|---|---|---|
| WhiteLabel account (tech providers) | $130/mo flat | ₹12,379 | Charged regardless of property count |
| Per HOTEL | $7/property/mo | ₹667 | Flat per property, any room count |
| Per VACATION RENTAL | $0.50/unit/mo | ₹48/unit | Units = room types × available units ≈ total sellable rooms |
| Messages & Reviews add-on | same again ($7 / $0.50) | — | Optional — skip at launch |

The hotel/vacation-rental split is the one place a real misunderstanding is possible: **their own API docs say `property_type` "affects billing" ("hotel" vs "apartment"/vacation-rental types)**. Your ICP — a 10–25-room homestay/guest house — sits exactly on the boundary:

| Property size | As "hotel" ($7) | As units ($0.50 × rooms) | Cheaper |
|---|---|---|---|
| 10 rooms | ₹667 | ₹476 | Units |
| 14 rooms | ₹667 | ₹667 | Equal — the crossover |
| 15 rooms | ₹667 | ₹714 | Hotel |
| 25 rooms | ₹667 | ₹1,190 | Hotel |

So even winning the classification argument only helps small properties, and only down to ₹476. **The conclusion below survives either classification.**

## 3. What Channex would bill StayDocs — worked examples

Assuming hotel rate ($7) per connected property + the flat fee:

| Connected properties | Monthly bill (USD) | Monthly bill (₹) | Effective ₹/property |
|---|---|---|---|
| 1 (pilot) | $137 | ₹13,045 | **₹13,045** |
| 10 | $200 | ₹19,044 | ₹1,904 |
| 50 | $480 | ₹45,706 | ₹914 |
| 200 | $1,530 | ₹145,687 | ₹728 |

Two things to see here: the flat fee makes the first properties absurdly expensive (a single pilot costs ₹13K/mo), and the effective cost never falls below the **₹667/property floor** no matter the scale.

## 4. What it does to YOUR plans (docs/08 FINAL structure)

Contribution per instant-sync property = plan revenue − Channex − WhatsApp ₹30, before the flat fee:

| Scenario | Revenue | Channex cost | Contribution |
|---|---|---|---|
| Pro ₹399, 1 instant-sync property (hotel) | ₹399 | ₹667 | **−₹298/mo LOSS** |
| Pro ₹399, best case (10-room, unit pricing) | ₹399 | ₹476 | **−₹107/mo LOSS** |
| Max ₹999, 1 property (hotel) | ₹999 | ₹667 | +₹302 (~30%) |
| Max ₹999, 3 properties included (hotel) | ₹999 | ₹2,001 | **−₹1,092/mo LOSS** |
| Extra property add-on at planned ₹149 | ₹149 | ₹667 | **−₹518/mo LOSS** |

Read that first row again: under ANY classification, instant sync included in ₹399 Pro is dead. For it to fit inside ₹399, the per-property cost would need to be ≤ ~₹370 ($3.9) — you'd need Channex to nearly halve the quote.

**Flat-fee break-even:** at +₹302 contribution per property (₹999 for 1 property), you need **41 paying instant-sync properties** just to cover the ₹12,379/mo flat fee. At 200 properties the whole line makes ~₹48K/mo (~$504) — real but thin until volume pricing is negotiated.

## 5. Did you misunderstand anything? Honest audit

- The headline numbers: no misunderstanding. $130 + $7/hotel is what it says.
- **Genuine ambiguity 1 — classification.** Is a 12-room homestay a "hotel" or billed per unit? Their API docs say `property_type` affects billing; the email doesn't define the boundary. Worth ₹191/property/mo on small properties. Ask.
- **Genuine ambiguity 2 — when billing starts.** Channex's public pricing has stated "we only charge for properties with active channels" (not re-verified today — their site wasn't reachable from this session). If true, a connected-but-not-yet-live property costs ₹0 — matters for onboarding lag. Ask.
- **The four questions Evan ignored** (from your own email): volume pricing at 10/50/200, whether a small PMS can start below WhiteLabel, INR billing, MMT/Goibibo onboarding. An answer that ignores every commercial question is an opening position, not a final price. That is your negotiation surface.

## 6. Is it our loss or not?

**Not lost:**
- CX1–CX3 code, the migration, the guard architecture — price-independent, all still correct.
- Staging + certification are free. CX4/CX5 can and should continue.
- Every price lives in `lib/billing.ts` / `lib/tiers.ts` — repricing is a one-line change by design.

**Would be a loss (avoid):**
- Flipping production now: ~₹13K/mo burn (~₹1.56L/yr) against roughly zero instant-sync revenue at current scale.
- Shipping CX6 with the docs/08 FINAL tier table as written: every instant-sync customer would be negative-margin — your best customers become your biggest losses, the exact inversion docs/08 §1 warned about.

**Net:** the plan's decision gate (docs/08 §2: "if the quote makes even Pro-with-1 unprofitable, instant sync moves to Max-only") fired. That branch was pre-agreed. This is a repricing event, not a write-off.

## 7. Options (in order of leverage)

1. **Negotiate first — single most effective move.** Reply to Evan asking: (a) tiered per-property pricing at 10/50/200 committed properties; (b) flat-fee waiver or reduction until N properties (common for early-stage PMS partners — he didn't say no, he said nothing); (c) classification ruling for 10–25-room homestays/guest houses; (d) billing start condition; (e) INR invoicing. Draft below.
2. **Reprice instant sync as its own unit, not an inclusion.** Two workable shapes at the quoted cost:
   - Add-on: Pro/Max base plans unchanged; instant sync = **+₹899–999/mo per property** (margin ₹200–300). Owner framing: "less than one night's tariff to never get double-booked."
   - Max-only: ₹999 includes ONE instant-sync property (margin ₹302); each extra +₹899. The planned "+₹149 per extra" and "3 included in Max" are mathematically dead — remove them.
   - Sanity check on willingness to pay: a single double-booking refund + reputation hit costs an owner more than ₹899, and going to Channex directly would cost an owner retail anyway. The problem is your ₹399 anchor, not the market.
3. **Delay the production flip** until either negotiation lands ≤₹300/property, or you have ~10+ pre-committed instant-sync pilots at the new price (cuts the burn window). Certification can be completed and parked.
4. **Later, if talks stall:** price-check alternative middleware. Not this week — switching costs exceed the spread until the negotiation answer arrives.

## 8. Draft reply to Evan (send from helpdesk@staydocs.com)

> Hi Evan,
>
> Thanks for the numbers. Before we commit, five specifics:
>
> 1. Our properties are 10–25-room independent homestays and guest houses in India. Under your model, do these bill as hotels ($7) or per unit ($0.50 × rooms)? What determines the classification on your side?
> 2. Does the per-property fee apply from property creation, or only once it has an active channel connection?
> 3. We asked about volume: what does per-property pricing look like at 10, 50, and 200 connected properties on a committed ramp?
> 4. The $130/mo platform fee is heavy for our first months while we onboard our initial properties. Do you offer a reduced or waived platform fee until a partner crosses a property threshold (e.g. 25)?
> 5. Is INR invoicing available, and what are the MMT/Goibibo onboarding specifics once a property's direct contract is in place?
>
> We're mid-integration against staging and intend to certify shortly — launch channels are Airbnb and Booking.com, so staging test accounts for both would help us book certification sooner.
>
> Best,
> Harish Gouda — Founder, StayDocs

## 9. Security note (unrelated to pricing, do not skip)

The email suggests installing a community "channex-claude-skill" plugin from a personal GitHub repo. **Do not install it.** Unsolicited "install this tool" instructions arriving by email are a standard supply-chain attack pattern — even when the sender is legitimate, the repo isn't audited and would run with access to your codebase. Your integration is already built from the official API docs; the plugin adds nothing.

## 10. Decisions for the owner (write these down once made)

- [ ] Send the negotiation reply (§8) — blocks final CX6 pricing.
- [ ] Pick the repricing shape (§7.2: add-on vs Max-only) pending Evan's answers — update docs/08 §0 and, at CX6, `lib/billing.ts` + `lib/tiers.ts` + paywall copy.
- [ ] Hold `CHANNEX_ENABLED=false` in production until the flat-fee/ramp answer is in.
- [ ] Continue CX4/CX5 on staging as planned — zero Channex cost.
