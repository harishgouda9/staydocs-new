# Which Integration — Decision Analysis (13 Jul 2026)

Synthesis of `CHANNEX-PRICING-QUOTE-ANALYSIS.md`, `CHANNEX-ALTERNATIVES-COMPARISON.md`, `ZODOMUS-DEEP-DIVE.md`. FX: $1 = ₹95.22 · €1 = ₹108.9. All middleware numbers verified from primary sources except SaasAro (self-published, diligence pending).

---

## 1. The recommendation up front

**Zodomus for launch (Airbnb + Booking.com + Agoda), conditional on a free-sandbox verification. Channex only if the negotiation lands at ≤$3/property with the flat fee waived. SaasAro runs a parallel diligence track and, if it verifies, becomes the MMT-era switch.** The reasoning is one sentence long: at your scale (0–100 properties) fixed cost decides survival, and Zodomus is the only verified-price option with zero fixed cost — every single customer is profitable from day one, while Channex burns ₹12,379/mo before your first rupee of instant-sync revenue.

But the vendor choice only makes sense against a fixed plan structure, so that comes first.

## 2. Revised plan structure (changes from docs/08 — made deliberately)

The council's FINAL table in docs/08 died with the Channex quote (instant sync inside ₹399 loses money under EVERY vendor — verified across three pricing analyses). Here is the revised structure this decision assumes:

| | Free | **Pro ₹399/mo** | **Max ₹999/mo** | **Instant sync add-on ₹999/property/mo** |
|---|---|---|---|---|
| Properties | 1 | 2 | 5 | applies per property |
| Rooms per property | 5 | 25 | 25 (100 total) | — |
| Calendar-link sync (~30 min) | 1 channel | Unlimited | Unlimited | — |
| Instant sync (seconds) | — | via add-on | via add-on | Airbnb + Booking.com + Agoda, up to 3 sites |
| Bookings | 30/mo | Unlimited | Unlimited | — |
| OCR screenshot import | 10/mo | Unlimited | Unlimited | — |
| WhatsApp daily summary | — | ✓ | ✓ all properties | — |
| Conflict prevention | ✓ | ✓ | ✓ | ✓ (the whole point) |

**What changed and why:**
1. **Instant sync moved out of every base plan into a ₹999/property add-on.** Not a preference — arithmetic. Included-in-Pro loses ₹107–298/property/mo under every vendor; included-in-Max collapses to ₹97/mo margin on busy properties. The add-on price is market-sane: retail channel managers in India (eZee/STAAH/AxisRooms class) cost ₹1,000–2,500/mo, and one prevented double-booking is worth more than ₹999 to a 15-room owner.
2. **Max no longer includes instant-sync properties** (docs/08 had 1–3 included). Max sells multi-property management + 100 rooms + WhatsApp-everywhere. Cleaner: every instant-sync unit is priced identically wherever it's bought.
3. **The "+₹149 per extra instant-sync property" is deleted** — it was priced below every vendor's raw cost.
4. **Add-on covers up to 3 booking sites** — matches Zodomus's per-channel cost curve and caps COGS exposure; a fair-use line in ToS covers pathological booking volumes.
5. Free tier, room caps, calendar-link limits: unchanged. The 25-room cap does double duty — it's also what keeps worst-case middleware COGS bounded (§4).

## 3. Per-tier profit & loss under each vendor

COGS assumptions: WhatsApp ₹30/property; Zodomus = room types × channels × ₹54.5 + bookings × ₹10.9; Channex = ₹667/property (hotel rate) + ₹12,379/mo flat; SaasAro = ₹499 flat/property (≤30 rooms — unverified).

**Per customer, monthly (standard property: 15 rooms, 3 room types, 2 sites, 30 OTA bookings):**

| Plan bought | Revenue | Zodomus margin | Channex margin (before flat) | SaasAro margin |
|---|---|---|---|---|
| Pro alone (calendar links only) | ₹399 | **+₹369 (92%)** | +₹369 (92%) | +₹369 (92%) |
| Pro + instant sync | ₹1,398 | **+₹714 (51%)** | +₹701 (50%) | +₹869 (62%) |
| Max alone (multi-property, calendar links) | ₹999 | **+₹969 (97%)** | +₹969 (97%) | +₹969 (97%) |
| Max + 1 instant-sync property | ₹1,998 | **+₹1,314 (66%)** | +₹1,301 (65%) | +₹1,469 (74%) |

Per-property margins look near-identical per vendor — **the entire difference is the fixed fee and the volume behavior:**

**Business-level P&L of the instant-sync line (add-on units sold × margin − platform fee):**

| Instant-sync properties sold | Zodomus | Channex | SaasAro |
|---|---|---|---|
| 1 (first pilot) | **+₹315** | −₹12,077 | +₹470 |
| 5 | **+₹1,573** | −₹10,869 | +₹2,350 |
| 10 | **+₹3,146** | −₹9,359 | +₹4,700 |
| 41 | +₹12,900 | ±₹0 (break-even) | +₹19,270 |
| 100 | +₹31,460 | +₹17,821 | +₹47,000 |
| 200 | +₹62,920 | +₹48,022 | +₹94,000 |

**Maximum-rooms / volume sensitivity (where each vendor's pricing bites):**

| Property profile | Zodomus COGS | Channex COGS | Add-on margin @₹999 (Zodomus) |
|---|---|---|---|
| Small & quiet (10 rooms, 2 types, 2 sites, 15 bookings) | ₹382 | ₹667 | **+₹617** |
| Standard (15 rooms, 3 types, 2 sites, 30 bookings) | ₹654 | ₹667 | **+₹345** |
| At the cap, busy (25 rooms, 4 types, 3 sites, 50 bookings) | ₹1,199 | ₹667 | **−₹200** |

That last row is the honest weakness of Zodomus: your BUSIEST properties — the happiest customers — earn the least, and the extreme tail loses money. Three facts keep it acceptable: the 25-room cap bounds it (~₹1,200 worst case, not unbounded); the loss case needs 3 sites AND 50+ bookings simultaneously (rare; most owners run 2 sites); and the blended portfolio stays comfortably positive (a realistic 10-property mix ≈ +₹300 avg margin/unit). Channex's flat $7 is the mirror image: predictable per property, but you pay ₹12,379/mo for that predictability — at 10 properties that's ₹1,238/property of pure insurance premium. If the tail worries you, charge +₹199/mo for the 3rd site — it exactly covers Zodomus's 3rd-channel cost.

## 4. The decision matrix

| Criterion | Channex ($130 + $7) | Zodomus (usage) | SaasAro (₹499) |
|---|---|---|---|
| Price verified? | ✓ written quote | ✓ published, self-serve | ✗ blog price, vendor unverified |
| Fixed monthly cost | **₹12,379 — fatal at your scale** | ₹0 | ₹0 known |
| Profitable from customer #1 | ✗ (needs 41) | **✓** | ✓ (if real) |
| Launch OTAs (Airbnb, Booking) | ✓✓ certified + test accounts | ✓ certified (Airbnb depth to verify) + Agoda | claimed |
| MMT/Goibibo (~60% of Indian OTA volume) | ✗ per-property direct contracts | ✗ | **✓ native (+Yatra, EaseMyTrip)** |
| Inbound bookings | Webhooks + revisions + ack (best-in-class) | Polling (~1-min cron; fine, weaker) | unknown |
| Integration already built | **~60% (CX1–CX3 done, gate-tested)** | ~70% reusable, 3 phases rework | unknown API, assume similar rework |
| Margin predictability per property | **High (flat $7)** | Medium (volume-linked, bounded by room cap) | High if real |
| Vendor risk | Low (established, certified, white-label contract) | Medium (tiny team, no SLA page, thin footprint) | **High (unverified everything)** |
| Cost at 200 properties (standard mix) | ₹145,687 | ₹130,800 | ₹99,800 |

## 5. Why Zodomus wins (and exactly when it wouldn't)

**Why it wins now:** every criterion that kills you at small scale — fixed cost, break-even count, price verification — Zodomus wins outright. The criteria it loses (inbound elegance, margin predictability, vendor size) are all survivable and bounded, and its one economic weakness (volume-linked COGS) is capped by your own 25-room product limit. With the revised plans, the P&L reads: Pro stays a 92%-margin cash cow, every add-on unit earns ~₹345 standard / +₹617 small, and the instant-sync line is profitable at ONE customer. No other verified option can say that sentence.

**When the answer flips — write these triggers down:**
1. **Channex replies with ≤$3/property AND a flat-fee waiver below ~25 properties** → stay on Channex. The finished integration, webhooks, staging test accounts, and white-label contract beat a 3-phase rework for a marginal COGS difference.
2. **Zodomus sandbox fails verification** (Airbnb mapping shallow, queue loses reservations, latency poor) → Channex-negotiated if available, else SaasAro diligence becomes urgent.
3. **SaasAro passes hard diligence** (verified Booking.com partner listing, provable Airbnb status, sane webhook/queue mechanics, referenceable PMS clients) → strongest long-term option: cheapest, flat-priced, and the only one that makes "MakeMyTrip updates in seconds" a sellable line in a market where MMT+Goibibo is ~60% of OTA volume. Realistic sequencing: launch on Zodomus, revisit SaasAro when MMT demand shows up in sales calls.
4. **You cross ~150–200 instant-sync properties** → the flat-fee objection dies and every vendor will negotiate; re-run this analysis with real volume data.

One deliberate non-option: running two middleware vendors at once (e.g., Zodomus for Airbnb + SaasAro for MMT). Your one-method-per-OTA-per-property invariant could technically support it, but it doubles the client/ingest/ops surface for a team of one. Pick one; the calendar link covers the gaps — that's what the coexistence architecture is for.

## 6. What this costs you in build time

Switching to Zodomus ≈ 3 phases: client + schema mapping delta (CX2-lite), connect-flow rework (CX3-lite), poll-based ingest (CX4 variant). CX1's tiers, CX2's math/placement/outbox pattern, CX3's guards and UI carry over. The CX4 phase you were about to start is where the vendor fork lives — which is why the sandbox verdict should come BEFORE building CX4, not after.

## 7. This week, in order

1. Register the **free Zodomus sandbox**; run the 5-point verification (Airbnb depth, ARI push, test reservation → queue semantics, latency, Agoda). ~Half a day. Converts the recommendation from conditional to final.
2. Send the **Channex negotiation reply** (drafted in the pricing analysis) — a yes on trigger #1 changes the answer, and it costs one email.
3. Book the **SaasAro demo** with the diligence checklist (alternatives report §5).
4. Update `docs/08` §0 with the revised plan structure (§2 above) so CX6 builds against the right numbers: `TIER_LIMITS` gains `instantSyncAddonPaise: 99900`, included-instant-sync counts go to 0.
5. CX4 waits for the sandbox verdict — everything else already committed keeps its value either way.

## 8. Also checked and ruled out: Apaleo, QloApps (13 Jul)

**Apaleo — wrong category, wrong economics.** It's an API-first PMS *platform* (Germany), i.e., an alternative to StayDocs's own Supabase core, not a middleware you plug into it. Building on it would mean discarding the bookings engine, the `no_double_booking` exclusion constraint, and everything committed since CX0 — to become a UI on someone else's PMS. And it does not even include channel management: OTA connectivity comes from third-party channel managers in its app store — Channex itself is one of the listed apps, alongside RoomCloud and Amadeus. Price kills it independently: from **€9/room/month with a minimum commitment** ≈ ₹980/room ≈ **₹14,700/mo for a 15-room property** before adding a channel manager — 15× the entire Max plan. Apaleo is built for European hotels at €100+ ADR, not ₹1,500/night homestays.

**QloApps — two products, neither fits.** The open-source PMS (Webkul, India) is free but it's a *competing PMS*, not middleware — same architecture-abandonment problem as Apaleo, plus PHP/PrestaShop stack. Its separate hosted **QloApps Channel Manager** is a retail SaaS at **$30/property/mo (₹2,857), $25 at 6+ properties** — the most expensive per-property option surveyed (4.3× Zodomus, 4× the Channex per-property rate), priced for individual owners rather than wholesale for PMS vendors. OTA coverage: Booking, Expedia, Airbnb, Agoda, Yatra — Yatra is a nice Indian touch, but no MMT/Goibibo, which is the only India gap worth paying for. It pairs with the QloApps PMS; it isn't positioned as white-label API middleware.

| | Apaleo | QloApps CM | vs Zodomus |
|---|---|---|---|
| Category | PMS platform (replaces your core) | Retail channel manager SaaS | API middleware (what you need) |
| Cost, standard property | ~₹14,700/mo + CM extra | ₹2,857/mo | ₹654/mo |
| MMT/Goibibo | ✗ | ✗ (Yatra only) | ✗ |
| Fits ₹999 add-on economics | ✗ (−₹13,700/unit) | ✗ (−₹1,888/unit) | ✓ (+₹345/unit) |

No change to the recommendation. Sources: [apaleo.com/pricing](https://apaleo.com/pricing), [Apaleo Store — channel managers](https://store.apaleo.com/distribution/channel-manager) (incl. [Channex](https://store.apaleo.com/apps/channex)), [hoteltechreport — Apaleo](https://hoteltechreport.com/operations/property-management-systems/apaleo-pms), [qloapps.com](https://qloapps.com/), [QloApps Channel Manager](https://qloapps.com/qloapps-channel-manager/), [softwaresuggest — QloApps CM pricing](https://www.softwaresuggest.com/qloapps-channel-manager), [G2 — QloApps CM pricing](https://www.g2.com/products/vinay-yadav-qloapps-channel-manager/pricing)
