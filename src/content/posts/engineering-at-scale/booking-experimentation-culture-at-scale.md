---
title: "Booking.com's Experimentation Culture: When A/B Tests Are How the Company Thinks"
slug: "booking-experimentation-culture-at-scale"
description: "How Booking.com made controlled experiments the default decision tool, with a platform that had to assign, measure, and stop tests without wrecking the hotel funnel."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Booking.com"
tags:
  - Engineering at Scale
  - Booking.com
  - Experimentation
  - Culture
sources:
  - title: "Booking.com Engineering"
    publisher: "Booking.com"
    url: "https://medium.com/booking-com-engineering"
  - title: "Experimentation at Booking.com"
    publisher: "Booking.com"
    url: "https://booking.design"
---

Booking.com's public engineering and design writing has long described a company that would **rather run an experiment than argue over a mockup**.

At the scale of a global travel funnel, a 0.5% change in conversion is enormous money. It's also very easy to fool yourself about.

The culture only works if the platform makes a **correct A/B test easier** than shipping and praying. That means getting four things right:

- **assignment** (who sees which version),
- **exposure logging** (recording who actually saw it),
- **metric definitions**,
- **guardrails** against the ways travel data lies: seasonality, users stacked in several tests, and bookings that complete days after the click.

## Assignment is a product decision

Users must **stay in the same bucket**. Otherwise the page flickers between versions, and the statistics rot.

Booking's experiments often span web and app, logged-in and anonymous visits, and several properties belonging to the same traveller.

**Identity stitching** (linking a cookie to an account when someone logs in) can move a person from one bucket to another if you're sloppy. That's a bias, not a detail.

Hash on a **stable ID**, and document what happens when that ID first appears.

**Experiments that overlap collide.** Too many tests on the same funnel interact with each other. The platform needs:

- policies for which experiments may overlap,
- **mutually exclusive layers** for things that can't combine (like two different checkout button colours),
- a **catalogue**, so teams can see when they're about to test the same surface.

Without that, "experimentation culture" is just a pile of confounded p-values.

## Metrics that fit travel

- **A click isn't a booked night.**
- **A booked night can be cancelled.**

Revenue metrics need time windows and attribution.

**Peeking** at results every hour, and stopping as soon as p < 0.05, is how you mass-produce false positives. Sequential testing, or fixed time horizons, should be built into the tool, not left as a reminder on a wiki.

**Guardrail metrics** (site error rate, search latency, refund rate) must be able to **pause a test automatically**. A "winner" that tanks mobile performance isn't a winner.

Booking's famous volume of tests also produces a library of **"this did nothing"** results. That library is an asset, if people can find it. Otherwise the company re-runs the same button experiment every two years.

## How industrial A/B testing goes wrong

**The join bug.** Assignment happens at page load, but conversions are logged with a different ID. The experiment "wins" because of a broken join.

The fix: one schema for exposure events, and analysis that only counts users who were actually exposed.

**Ramping at the wrong time.** Going to 100% on the Friday before a holiday weekend in a key market. Travel has spikes, so your sample isn't stable over time.

**Ignoring sample-ratio mismatch (SRM).** If a 50/50 test ends up with clearly unequal groups, something's broken, even if the dashboard still shows a green tick. SRM is a stop-the-line signal.

**Experiments that never die.** Sharing one system for feature flags and experiments is good. Using an experiment as a permanent flag is how you never clean anything up.

**Interaction effects.** Two winning tests shipped together can lose. Keep a **holdout** group.

If you copy Booking's culture without statistical review, you'll ship noise and call it empiricism.

- Give engineers a default analysis that's hard to misuse.
- Give them a route to a specialist for effects that differ between user groups.
- Don't hide long-term cancellation effects by ending the measurement window one hour after the click.

## What to take away

- Make correct assignment and exposure logging easier than shipping without instrumentation.
- Build sequential testing, and automatic pausing on guardrails, into the platform, not a style guide.
- Treat sample-ratio mismatch as a first-class incident.
- Archive the null results. They're how you stop repeating the same test.
