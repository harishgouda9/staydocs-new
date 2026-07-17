# Middleware Alternatives to Channex — Research (13 Jul 2026)

Companion to `CHANNEX-PRICING-QUOTE-ANALYSIS.md`. FX: $1 = ₹95.22, €1 = ₹108.9 (verified 13 Jul). Standard worked example throughout: one 15-room property, 3 room types, 2 channels (Airbnb + Booking.com), ~30 OTA bookings/mo.

## 1. Verdict

Yes, cheaper options exist — two of them materially cheaper. **Zodomus** (€-priced, pay-per-use, certified on exactly your two launch OTAs, no platform fee) and **SaasAro** (Indian, ₹499/property/mo, native MMT/Goibibo — but needs diligence). Neither rescues "instant sync included in Pro ₹399" — even the cheapest option costs ~₹450–650/property/mo all-in, so the add-on/Max-only repricing conclusion stands regardless of vendor. What the alternatives DO change: they delete the **₹12,379/mo flat fee**, which is the actual killer at your scale — with Channex you're −₹9,400/mo at 10 instant-sync customers; with Zodomus you're +₹3,100/mo from customer one.

Equally important: **you cannot go around middleware.** Airbnb's API partner program is closed to new applicants (they approach partners, not the reverse), and Booking.com is currently **pausing new connectivity-provider integrations**. Direct integration is not a near-term option for either launch OTA. Middleware is mandatory; the only question is which one and at what price.

## 2. The candidates

| Provider | Pricing (as published) | ₹ for the standard property | Platform fee | Airbnb | Booking.com | MMT/Goibibo | Notes |
|---|---|---|---|---|---|---|---|
| **Channex** (quote in hand) | $7/property/mo (hotel) or $0.50/unit (VR) | ₹667 | **$130/mo (₹12,379)** | ✓ (+test accounts) | ✓ | ✗ per-property direct contract needed | Purpose-built PMS middleware; your integration is 60% done |
| **Zodomus** | €0.50 per room type per channel/mo + €0.10 per new booking | ₹327 + ₹327 bookings ≈ **₹654** (≈₹436 at 10 bookings) | **None** | ✓ certified | ✓ certified since 2019 | ✗ | API-first, developer-oriented, no setup fee; small Portuguese company |
| **SaasAro** (India) | ₹499/mo per property (0–30 rooms), ₹550 (30–50) | **₹499** | None published | claimed | claimed | **✓ native** (+ Yatra, EaseMyTrip, Cleartrip, IRCTC) | White-label API for PMS companies; young vendor — claims unverified, see §5 |
| **Su (su-api.com)** | Quote-only | ? | ? | ✓ | ✓ | 225+ channels — likely ✓ | White-label channel manager built specifically for PMS companies; 10K properties, 90+ PMS partners since 2020. Direct Channex competitor — get the quote |
| **WuBook WooDoo** | €7/channel/property/mo (≤3 channels) | 2 × €7 = **₹1,525** | None | ✓ | ✓ | ✗ | API-integrable but pricier than Channex per property |
| **Beds24** | ~€8.40 base + €0.55 per room-type-channel link | ≈ **₹1,270** | None | ✓ | ✓ | ✗ | Full PMS/CM with API; reseller program; more product than you need |
| **Booking.com direct** | Free (no license fee published) | ₹0 | — | — | **Paused for new providers** | — | Long-term COGS killer, currently closed door |
| **Airbnb direct** | — | — | — | **Closed program** | — | — | Invite-only; middleware is the only Airbnb route |

Not pursued: Rentals United / NextPax (vacation-rental distribution networks, quote-based, aimed at large VR portfolios), STAAH / eZee Centrix / AxisRooms (Indian, strong MMT connectivity but owner-facing products; white-label partner pricing is quote-only — worth one email each if SaasAro fails diligence).

## 3. Worked pricing examples (the thing to actually feel)

Monthly middleware bill, standard property (3 room types, 2 channels, 30 OTA bookings):

| Portfolio | Channex (quoted) | Zodomus | SaasAro |
|---|---|---|---|
| 1 property (pilot) | **₹13,045** | ₹654 | ₹499 |
| 10 properties | ₹19,044 | ₹6,540 | ₹4,990 |
| 50 properties | ₹45,706 | ₹32,700 | ₹24,950 |
| Effective ₹/property at 10 | ₹1,904 | ₹654 | ₹499 |

Zodomus mechanics: cost scales with room types × channels + bookings, not rooms. A 25-room property with 5 room types on 2 channels = €5 + bookings ≈ ₹545–870/mo. A quiet 10-room homestay with 2 room types = €2 + ~€1–2 ≈ **₹330–430/mo**.

## 4. What each option does to YOUR unit economics

Contribution per instant-sync property under the repriced structure (Max ₹999 includes 1 property; WhatsApp ₹30):

| Vendor | COGS/property | Contribution | Break-even on platform fee |
|---|---|---|---|
| Channex as quoted | ₹667 + flat share | +₹302 before flat | **41 properties** before ₹1 of profit |
| Channex negotiated (target $3, flat waived) | ₹286 | +₹683 | none |
| Zodomus | ~₹550–650 | +₹315–420 | **none — profitable from customer 1** |
| SaasAro (if diligence passes) | ₹499 | +₹470 | none |

And the check that matters at today's size — total monthly P&L of the instant-sync line at 10 paying Max customers: Channex −₹9,360/mo, Zodomus +₹3,150/mo, SaasAro +₹4,700/mo.

Note what does NOT change: even at ₹436–499 COGS, instant sync inside Pro ₹399 is still negative. The add-on / Max-only repricing decision from the pricing analysis stands under every vendor.

## 5. Risks — read before falling in love with the cheap options

- **SaasAro:** young Indian vendor, marketing-heavy site, "10,000+ properties" self-claimed, founding date not even published, and a conflicting "starts at ₹25,000" figure on SoftwareSuggest (likely the annual PMS suite). Their Airbnb/Booking "certified" status is asserted, not evidenced — and Airbnb's program being invite-only makes that claim worth checking hard. Your entire product promise is "never double-book"; middleware that drops updates destroys it. Diligence checklist for the sales call: proof of Booking.com Connectivity Partner listing + tier, proof of Airbnb partner status, webhook/booking-feed mechanics (pull-based? acked? replay-safe?), rate limits, update latency SLA, uptime history, 3 referenceable PMS clients, security posture. If they pass, they're the best India answer at the best price. If they dodge, walk.
- **Zodomus:** small company, no MMT (so MMT stays on calendar link — which your coexistence architecture already handles as a designed-for case). Per-booking fee means COGS scales with guest volume — cap exposure by assuming 40–50 bookings/property/mo in pricing. Certification claims (Booking since 2019, Airbnb, Expedia) should be verified in Booking.com's public partner directory before committing.
- **Su:** no public pricing — could be Channex-priced. Its value here is partly as a real competing quote in your Channex negotiation.
- **Switching cost (honesty about your own code):** CX1's schema, CX2's availability math + placement + outbox pattern, and CX3's coexistence guards + UI are provider-agnostic. What's Channex-shaped: `lib/channex/client.ts`, the connect/room-type actions' API payloads, and the CX4 webhook/revisions ingest design. A vendor swap ≈ rebuild the client + connect payloads + inbound ingest — roughly 30–40% of the total Channex build, not a restart. Real, bounded, and worth it if the spread is ₹12K/mo.

## 6. Recommended play (this week, in order)

1. **Send the Channex negotiation reply** (§8 of the pricing analysis) — unchanged, but you now negotiate from strength: you have two named cheaper alternatives and one pending quote.
2. **Same day, request a Su quote** (white-label, PMS-focused, direct Channex rival) and **open a Zodomus account** — no setup fee, pay-per-use; you can trial it against staging-style flows for a few euros.
3. **Book a SaasAro demo call** with the §5 diligence checklist. Their MMT/Goibibo coverage is the one capability nobody else on this list has at this price — it's worth an hour to find out if it's real.
4. **Decision gate (hold CX4 vendor-specific work ~1 week if possible):** if Channex comes back ≤ $3/property with the flat fee waived below 25 properties, stay — the integration head start is worth a small premium. If they hold at $130+$7, switch to Zodomus for Airbnb+Booking launch (MMT stays on calendar link exactly as docs/07 already planned) and keep SaasAro/Su as the MMT-era decision.
5. Whatever happens, **production stays off** (`CHANNEX_ENABLED=false`) until a vendor is chosen at a price that clears the ₹999 Max structure.

## 7. Sources

- Zodomus pricing & certifications: [zodomus.com/pricing](https://www.zodomus.com/pricing), [zodomus.com/aboutus](https://www.zodomus.com/aboutus), [zodomus.com/developers](https://www.zodomus.com/developers)
- SaasAro API pricing & OTA list: [saasaro.com/blog/channel-manager-api](https://saasaro.com/blog/channel-manager-api/), [saasaro.com](https://saasaro.com/), [softwaresuggest.com/saasaro](https://www.softwaresuggest.com/saasaro), [techjockey.com/detail/saasaro](https://www.techjockey.com/detail/saasaro)
- Su white-label channel manager: [su-api.com](https://www.su-api.com/), [su-api.com/private-label-channel-manager](https://www.su-api.com/private-label-channel-manager/), [hoteltechreport.com — Su Channel Manager](https://hoteltechreport.com/revenue-management/channel-managers/su-channel-manager)
- WuBook WooDoo per-channel pricing: [en.wubook.net/page/Partner-34.html](https://en.wubook.net/page/Partner-34.html), [en.wubook.net/prices](https://en.wubook.net/prices)
- Beds24 pricing & reseller: [beds24.com/pricing.html](https://beds24.com/pricing.html), [beds24.com/reseller.html](https://www.beds24.com/reseller.html), [wiki.beds24.com — Connect PMS with API](https://wiki.beds24.com/index.php/Connect_PMS_with_API)
- Booking.com connectivity partner requirements + integration pause: [connectivity.booking.com — Requirements](https://connectivity.booking.com/s/article/Requirements-for-becoming-a-Booking-com-Connectivity-Partner), [connectivity.booking.com — minimum requirements](https://connectivity.booking.com/s/partnerprogramme/minimum-requirements?language=en_US), [developers.booking.com/connectivity/docs](https://developers.booking.com/connectivity/docs)
- Airbnb API program closed to new applicants: [elfsight.com — Airbnb API guide](https://elfsight.com/blog/how-to-get-and-use-airbnb-api-partnership-and-integration/), [airbnb.com — API Terms](https://www.airbnb.com/help/article/3418), [news.airbnb.com — Preferred Software Partners](https://news.airbnb.com/announcing-our-2025-preferred-software-partners/)
- India market / MMT connectivity context: [axisrooms.com — channel manager](https://www.axisrooms.com/products/hotel-channel-manager/), [aiosell.com — MMT via channel manager](https://aiosell.com/blog/how-to-connect-makemytrip-via-channel-manager/), [partners.go-mmt.com — channel manager settings](https://partners.go-mmt.com/support/solutions/folders/81000143618)
- EUR/INR July 2026: [exchangerates.org.uk — EUR-INR 2026](https://www.exchangerates.org.uk/EUR-INR-spot-exchange-rates-history-2026.html)
