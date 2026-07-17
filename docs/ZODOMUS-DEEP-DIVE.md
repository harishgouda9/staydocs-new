# Zodomus Deep-Dive + Pricing Model Analysis (13 Jul 2026)

Companion to `CHANNEX-PRICING-QUOTE-ANALYSIS.md` and `CHANNEX-ALTERNATIVES-COMPARISON.md`.
FX: $1 = ₹95.22 · €1 = ₹108.9. Standard property used throughout: 15 rooms, 3 room types, 2 channels (Airbnb + Booking.com), 30 OTA bookings/mo. WhatsApp COGS ₹30/property/mo. Fixed infra (Vercel/Supabase/Sentry) excluded from per-unit COGS, consistent with docs/08.

---

## 1. Verdict

Zodomus is real, cheap, and technically compatible with ~70% of what you've already built — but it is a different *shape* of middleware than Channex, and the differences are exactly where the work is: per-channel (not hub) mapping, and inbound bookings by **polling, not webhook**. Cost per property lands at **₹436–₹872/mo** depending on booking volume, with **no platform fee** — which flips your instant-sync line from −₹9,400/mo to +₹3,100/mo at 10 customers. On the single-₹999-plan question: it's roughly a wash on gross margin under central assumptions and strictly worse under pessimistic ones — the two-tier ladder survives the analysis (§6).

## 2. What Zodomus actually is

Small Portuguese developer-focused company ("a small team of developers with 25+ years of experience"), selling exactly one thing: a REST/JSON channel-manager API. Certified Booking.com partner since 2019, plus Expedia and Airbnb certifications claimed; **Agoda is listed on their features page** — so 3 of your 4 OTAs (all except MMT/Goibibo). PCI-DSS compliant. Free sandbox until production, no setup fee, support directly from their developers.

**Pricing (published, self-serve):** €0.50 per listing (room type) per channel per month + €0.10 per new reservation. Nothing else.

| Standard property | Calculation | ₹/mo |
|---|---|---|
| Fixed part (3 room types × 2 channels) | €3.00 | ₹327 |
| + 10 bookings/mo | €1.00 | **₹436 total** |
| + 30 bookings/mo | €3.00 | **₹654 total** |
| + 50 bookings/mo | €5.00 | **₹872 total** |
| Add Agoda as 3rd channel (30 bookings) | €4.50 + €3.00 | ₹817 total |

Note the shape: cost scales with room types × channels and with booking volume — not with rooms. A quiet 10-room, 2-room-type homestay costs ~₹327/mo; a busy 25-room property on 3 channels can reach ~₹1,100. Budget at the 40–50-bookings level when pricing your plans, not the best case.

## 3. Technical compatibility with the StayDocs codebase (from their OpenAPI spec)

Verified against the full endpoint list (their published OpenAPI v3 spec): auth is HTTP Basic; base `https://api.zodomus.com`; key endpoint families: `/property-activation`, `/rooms-activation` (mapping), `/availability`, `/rates` (ARI push), `/reservations-queue`, `/reservations` (inbound), `/property`, `/room`, `/rate` POSTs (content — **Booking.com only**), `/reservations-createtest` (test bookings — useful for gates).

### What survives unchanged (the provider-agnostic core — most of CX1–CX3)
- `bookings` table, exclusion constraint, three-layer conflict guarantee — untouched by definition.
- `lib/channex/availability.ts` (pure math), `lib/channex/placement.ts` — unchanged.
- The outbox pattern (enqueue-in-transaction, coalesce, backoff) — pattern unchanged.
- Coexistence guards, both directions — unchanged (they check `sync_method`, not the vendor).
- The entire settings UI, owner language, tier gating, demo mode — unchanged ("instant sync" never named a vendor, by design).

### What changes (the real switching cost)
| Area | Channex shape | Zodomus shape | Work |
|---|---|---|---|
| Hub model | Channex owns property/room-type entities; ONE push fans out to all OTAs | **Per-channel**: activate each OTA property by its OTA-side ID; map rooms per channel; push ARI per channel | Schema delta (per-channel mapping IDs — additive migration 0007); coalescer gains a channel dimension (≤2 calls × N channels, still trivial volume) |
| Property creation | Creates properties/room types on its side | Mapping-first: owner must already have the OTA listing (content-creation APIs exist for Booking.com only) | Connect flow asks for the OTA property ID instead of creating one. Fits your ICP — owners switching from manual/iCal already have listings |
| Inbound bookings | Webhook trigger → pull revision → ack | **`GET /reservations-queue` polling — no webhook found in public docs** | CX4 becomes a pg_cron poll (every minute) instead of a webhook route. Owner-visible latency ~≤1 min — still "instant" vs the 30-min calendar link. Confirm queue/ack semantics in sandbox |
| Client | `user-api-key` header, JSON:API-ish envelopes | HTTP Basic, plain JSON | Rewrite `client.ts` (~a day of the original effort) |

**Effort estimate, honestly:** a client rewrite + connect-flow rework + poll-based ingest ≈ 30–40% of the total Channex track — call it 3 phases of the size you've been doing. CX2/CX3's pure modules and guards carry over. Not free, decisively not a restart.

## 4. Quality signals and challenges (the caution list)

1. **Tiny company / bus factor.** No published team size, no status page or SLA found, near-zero public review footprint (no Hotel Tech Report profile of substance, no Reddit history). The Booking.com-partner-since-2019 longevity and OTA certifications are the trust anchors — verify the Booking.com partner-directory listing and the Airbnb certification in the sandbox onboarding before believing them.
2. **Airbnb depth unverified.** Their older public docs are Booking/Expedia-heavy; Airbnb was added later. What subset of Airbnb functionality (mapping, availability, pricing, cancellations) is actually supported must be proven in sandbox — this is diligence item #1, since Airbnb is a launch OTA.
3. **Polling-based inbound (apparent).** Acceptable (1-min cron ≈ instant in owner terms) but weaker than Channex's webhook+revisions+ack design; exactly-once semantics of their queue need testing (replays, missed polls).
4. **Per-booking fee = variable COGS.** A viral property with 80 bookings/mo costs ₹327 + ₹872 = ~₹1,200. Cap your exposure in plan design (fair-use clause or price at the P75 volume).
5. **No MMT/Goibibo, ever visible on roadmap.** MMT stays on calendar link — your coexistence architecture treats this as a designed-for case, so it's a non-event technically, but it means the "instant sync" pitch is Airbnb/Booking/Agoda only.
6. **EUR billing** — cross-border card + ~₹109/€ FX drift; small but real.
7. **No white-label contractual framing.** Channex's WhiteLabel tier is a tech-provider contract; Zodomus is self-serve. Fine at your size; re-examine at 100+ properties (also your negotiation moment).

## 5. Detailed price model: StayDocs subscription vs middleware COGS

Contribution per instant-sync property (₹, monthly; middleware at 30 bookings + WhatsApp ₹30):

| Structure | Revenue | Channex (₹667 + flat) | Zodomus (₹654) | SaasAro (₹499, unverified) |
|---|---|---|---|---|
| Instant sync inside Pro ₹399 | 399 | **−298** | **−285** | **−130** |
| Max ₹999, 1 property included | 999 | +302 (then −₹12,379 flat) | **+315** | +470 |
| Add-on ₹899 on top of Pro ₹399 | 1,298 | +601 − flat share | **+614 (47%)** | +769 |
| Extra property add-on ₹899 | 899 | +202 | +215 | +370 |

Two structural facts fall out:
- **No vendor rescues "included in ₹399 Pro."** Even at SaasAro's ₹499 it's negative. The repricing decision (add-on or Max-only) is vendor-independent. Final answer on that question.
- **The flat fee is the whole difference at your scale.** The instant-sync line at 10 paying Max customers: Channex **−₹9,359/mo**, Zodomus **+₹3,146/mo**, SaasAro +₹4,700/mo. Channex needs 41 customers to reach ₹0; Zodomus is profitable from customer 1.

Portfolio bills for reference (standard property, 30 bookings):

| Properties | Channex | Zodomus | SaasAro |
|---|---|---|---|
| 1 | ₹13,045 | ₹654 | ₹499 |
| 10 | ₹19,044 | ₹6,540 | ₹4,990 |
| 50 | ₹45,706 | ₹32,700 | ₹24,950 |
| 200 | ₹145,687 | ₹130,800 | ₹99,800 |

Note the 200-property row: Channex's flat fee has amortized away and the per-property prices converge — Channex even wins on busy properties (flat ₹667 vs volume-scaled). **Zodomus is the right price structure for 0–100 properties; Channex's structure only makes sense at scale — which is precisely when you'll have the leverage to renegotiate anyone.**

## 6. The single-₹999-plan question

Model: one plan, ₹999/mo, everything included (WhatsApp + instant sync for 1 property), vs today's two-tier (Pro ₹399 / Max ₹999). Key variable: **attach rate** — what share of subscribers actually connect instant sync (only connected properties cost middleware money).

Per-customer margin under single ₹999 (Zodomus):

| Attach rate | Avg COGS | Margin/customer | Margin % |
|---|---|---|---|
| 30% | ₹227 | ₹772 | 77% |
| 60% | ₹422 | ₹577 | 58% |
| 100% | ₹684 | ₹315 | 32% |

Cohort comparison — 100 would-be paying customers (70 Pro-type + 30 Max-type), Zodomus COGS, 60% attach on the single plan; conversion = how many ₹399-type customers still buy at ₹999 (assumption, not data — the pilot decides this):

| Scenario | Customers | Revenue/mo | Gross margin/mo | vs two-tier |
|---|---|---|---|---|
| **Two-tier today** (70×399 + 30×999) | 100 | ₹57,900 | **₹35,280 (61%)** | baseline |
| Single ₹999 — optimistic (80% of Pro-types convert) | 86 | ₹85,914 | ₹49,600 | **+₹14,300** |
| Single ₹999 — central (50%) | 65 | ₹64,935 | ₹37,500 | ≈ wash |
| Single ₹999 — pessimistic (30%) | 51 | ₹50,949 | ₹29,400 | **−₹5,900** |
| Break-even | ≥45% of Pro-types must convert at ₹999 (at 60% attach) | | | |

And the trap the table hides: **the single plan advertises instant sync as included, which pushes attach toward 100% — and at 100% attach the margin is ₹315/customer, needing 112 customers to match two-tier's 100.** The plan design defeats its own economics. Under the Channex quote it's worse still (every attached customer −₹9,400 cumulative until 41).

Early-stage view (your actual next 6 months, ~10 paying customers): two-tier ≈ ₹3,530/mo GM; single-₹999 central ≈ ₹3,460/mo with only 6 customers instead of 10 — same money, fewer owners talking about you in a word-of-mouth market.

**Recommendation:** keep two tiers. The ₹399 calendar-link tier is your zero-COGS cash cow and your free→paid ladder (docs/08's council reasoning survives this analysis intact). If the ₹999-single idea is about simplicity, the simpler-AND-safer version is: **one base plan ₹399 + one add-on "Instant sync ₹899/property"** — two prices, clean pitch, every unit profitable on Zodomus from day one.

## 7. Cheaper-than-Zodomus sweep (asked and answered)

Checked: RoomCloud (rooms/channels-based, quote-only), Octorate (no free plan, quote-only), YieldPlanet (€40–250/property/mo). All at or above the WuBook/Beds24 band (₹1,200+). **Nothing verified cheaper than Zodomus (usage-based ₹330–870) or SaasAro (₹499 flat, India coverage, diligence pending).** The only cheaper thing than cheap middleware is your own iCal engine — which you already have, free, as the calendar-link tier.

## 8. Action list

1. **Register the free Zodomus sandbox** (no cost, no commitment) and run the 5-point proof: Airbnb mapping depth, availability+rates push on a test property, `reservations-createtest` → queue polling semantics (replay/ack), update latency, Agoda status. That converts every "claimed" in this document into "verified" for a few hours' work.
2. Keep the Channex negotiation live in parallel — their integration is built and gate-tested; if they come back ≤$3/property with the flat fee waived, staying is defensible.
3. Hold the CX4 build until the sandbox verdict (its webhook-vs-polling design depends on the vendor).
4. Pricing decision for CX6 regardless of vendor: two tiers, instant sync as ₹899 add-on or Max-only — not included in ₹399, not single-plan-₹999.

## 9. Sources

- Zodomus pricing / features / about: [zodomus.com/pricing](https://www.zodomus.com/pricing), [zodomus.com/features](https://www.zodomus.com/features), [zodomus.com/aboutus](https://www.zodomus.com/aboutus), [zodomus.com/developers](https://www.zodomus.com/developers)
- Zodomus API surface (OpenAPI v3): [github.com/joris/zodomus-gem](https://github.com/joris/zodomus-gem)
- Sweep: [Octorate pricing](https://octorate.com/en/pricing/), [YieldPlanet](https://www.yieldplanet.com/) via [softwarefinder.com/hotel-management/yieldplanet](https://softwarefinder.com/hotel-management/yieldplanet), [RoomCloud](https://www.roomcloud.net/), [hoteltechreport — RoomCloud](https://hoteltechreport.com/revenue-management/channel-managers/roomcloud-channel-manager)
- Prior quotes/context: Channex email 11 Jul 2026 (`CHANNEX-PRICING-QUOTE-ANALYSIS.md`), [SaasAro API pricing](https://saasaro.com/blog/channel-manager-api/), EUR/INR: [exchangerates.org.uk](https://www.exchangerates.org.uk/EUR-INR-spot-exchange-rates-history-2026.html)
