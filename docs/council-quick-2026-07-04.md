# Council (quick mode) — StayDocs tier structure, Channex trial, review-asking · 4 Jul 2026

**Question:** Finalize Pro/Max caps (Pro ₹399: 2 properties, 15 vs 25 rooms; Max ₹999: 4 vs 5 properties, 70 vs 100 rooms), whether instant sync (Channex) gets a free tier or 14-day trial, and whether to build auto review-requests for Max users.

Advisors: Contrarian, First Principles, Executor (parallel, independent). Full responses below the verdict.

---

## Where the council converges (3/3 on every point)

1. **Pro rooms = 25, not 15.** The ICP is 10–25 room properties; a 15-room cap prices the top half of the target market out of the entry plan — "a definitional error, not a pricing lever." Room caps carry zero COGS (availability math is free); restricting them protects nothing.
2. **Max = 5 properties / 100 rooms.** Generosity here is free and serves the common 2–3-guesthouse owner; restriction protects no cost.
3. **No free-tier instant sync. No self-serve 14-day trial.** Razorpay one-time orders cannot auto-convert a trial; setup eats days of the 14; expiry leaves half-connected OTA state — "the core promise inverts into the failure mode" (an owner who believes rooms are synced when they aren't is the exact catastrophe the product exists to prevent). The free/trial experience already exists and costs ₹0: the calendar link. Instant sync = paid-only, founder-installed (concierge onboarding is the real de-risking mechanism for a non-technical Gokarna owner).
4. **Don't build auto review-asking now.** OTA guests already get review requests from the OTA; OTA phone numbers are masked; what remains is consent-gated ~₹0.8/msg WhatsApp marketing to direct/walk-in guests — a feature no customer has asked for, built for a tier with zero customers. Validate manually first (founder sends review asks for one pilot's direct guests for a month); build only if owners mention it unprompted.
5. **The decision that actually matters isn't in the question:** do not activate the ₹12,400/mo Channex production commitment until pilot owners have prepaid for instant sync. At ~60–70% manual-renewal rates, real break-even is ~45 sustained payers, not 31. Current payers: one.

## Where the council splits

Nowhere material. Emphasis differs (Contrarian: trial = "double-booking machine"; Executor: validation = "five yes/no answers by Friday"), conclusions identical.

## The recommendation

Free: 1 property · 5 rooms · 1 calendar link · no instant sync.
Pro ₹399: 2 properties · 25 rooms each · unlimited calendar links · 1 instant-sync property (concierge-installed after payment).
Max ₹999: 5 properties · 100 rooms total (25/property) · unlimited calendar links · 3 instant-sync properties (+₹149/mo each extra).
No trial. No free sync. No review-asking feature this quarter.
Production Channex contract gated on ≥5 prepaid pilots.

## Do this first

WhatsApp all five pilot owners a one-page price card at ₹399 and ask for the first payment — five yes/no answers by Friday is the entire validation.

---

## Full advisor responses

### The Contrarian
The 14-day trial is a double-booking machine. Walk the timeline: owner starts trial, room-mapping plus OTA-side connection eats days 1–6, sync runs for a week, trial ends. Now what? Razorpay can't auto-charge, so the default outcome is expiry. Channex-side mappings don't gracefully "un-exist" — you either kill sync silently (owner believes rooms are synced when they aren't — the exact catastrophe your product exists to prevent) or you eat COGS on zombie properties. In a word-of-mouth market like Gokarna, one trial-lapsed owner who got double-booked *because of your trial* ends the company. The core promise inverts into the failure mode. Free-tier instant sync is the same flaw with permanent COGS attached — dead on arrival.

Second fatal flaw: you're finalizing plan architecture on evidence that says the opposite. Ten signups, most abandoned *onboarding* — before pricing ever mattered. You're committing ₹12,400/mo fixed burn needing 31 Pro subs to break even, with a manual-renewal system where churn is the default state every single month. At realistic 60–70% manual renewal, you need 45+ sustained payers. Current payers: one. You're signing a fixed-cost contract at ~40x your traction.

Review-requests: OTA numbers are masked, OTAs already send their own asks, so the feature only works for direct/walk-in guests — a marketing gadget with consent liability, built for a Max tier with zero customers, while the actual killer (onboarding abandonment) sits unaddressed. Don't build it.

The room-cap debate (15 vs 25, 70 vs 100) is bikeshedding — it's one constants file, and Pro at 15 rooms obviously excludes your stated 10–25 room ICP anyway.

Concrete implication: no trial, no free sync — instant sync is paid-only with founder-led setup, and don't sign Channex until 10 owners have pre-paid for it.

### The First Principles Thinker
Your caps decision contains a self-contradiction that settles it instantly: your ICP is "10–25 room owners," so a 15-room Pro cap means the top half of your own target market cannot buy your entry plan. A cap that excludes the customer you defined the product for isn't a pricing lever — it's a definitional error. Pro rooms = 25. And since caps are constants with zero COGS (iCal costs nothing), Max at 5 properties / 100 rooms is free generosity — restricting it protects no cost and blocks the exact multi-guesthouse owners you said are common.

Now reject the surface framing of the sync question. "Free tier vs 14-day trial" assumes a trial's job — de-risking purchase via self-serve auto-conversion — is doable here. It isn't. Razorpay one-time orders can't auto-convert, setup takes days of room-mapping, and churn leaves half-connected OTA state in a word-of-mouth market. A trial that can't convert and breaks things on exit is neither free tier nor trial: it's a liability generator. The actual de-risking mechanism for a non-technical Gokarna owner is you personally setting up their channels during the pilot. Instant sync is paid-only, concierge-onboarded. Done.

Review-requests: strip it to the job. OTA guests already get review asks from the OTA; OTA phone numbers are masked anyway. So you'd be building consent-gated ₹0.8/msg WhatsApp marketing for direct/walk-in guests only — a problem zero customers have voiced, unrelated to "never double-book a room." Don't build it. It's a feature for a company with users; you have one.

Concrete implication: set 25/100/5 in the constants file today, and do not sign the ₹12,400/mo Channex contract until at least 5 pilot properties have prepaid ₹399 for instant sync — that's the only decision here you can't cheaply reverse.

### The Executor
Nothing here can be validated by debating caps — it validates by asking your 4–5 Gokarna pilots to pay this week. Every number lives in one constants file; caps are the cheapest decision you'll ever make. Set them generously and stop: Pro = 2 properties / 25 rooms each, Max = 5 properties / 100 rooms. The 15-room Pro cap risks pricing out your literal ICP (16–25 rooms) to protect an upsell you have zero data on. Ship the generous version, watch what real payers hit.

Instant sync free tier is dead on arrival operationally: Channex certification is 2–4 weeks out, the official quote isn't even in, and Razorpay one-time orders mean a "14-day trial" cannot convert — it's you manually chasing a non-technical owner to re-pay after you spent days doing their room mapping. Worse, trial churn leaves half-connected OTA state. So: instant sync is paid-only, founder-installed. Don't sign the ₹12,400/mo Channex commitment until you have signed payments covering a meaningful slice of the 31-sub break-even — collect money first, activate COGS second. The calendar-link engine at ₹0 COGS is your free/trial tier; it already exists.

Review-requests: do not build. Masked OTA numbers, WhatsApp marketing-category consent, and ~₹0.8/msg make this weeks of work to duplicate what Airbnb/Booking already do. Validate it manually — you personally send review asks for one pilot's direct guests for a month. If owners mention it unprompted, then build.

Concrete implication: today, update the constants file (Pro 2/25, Max 5/100, instant-sync = paid-only flag, no review feature), then WhatsApp all five pilots a one-page price card at ₹399 and ask for the first payment — five yes/no answers by Friday is your entire validation.
