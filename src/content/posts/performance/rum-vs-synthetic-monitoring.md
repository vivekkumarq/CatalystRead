---
title: "RUM versus Synthetic Monitoring: Two Clocks for the Same User Promise"
slug: "rum-vs-synthetic-monitoring"
description: "What real-user monitoring actually samples, why synthetics still catch the outage in a region with no traffic, and how to budget both without two sources of truth."
publishedAt: "2026-08-27"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Observability
  - Web Development
  - SLOs
---

There are two ways to measure how fast and available your site is:

- **Synthetic monitoring** visits your URLs from a data centre on a schedule, like a mystery shopper.
- **Real-user monitoring** (RUM) records timings from the actual browsers and apps of people who visited.

They disagree all the time. That's useful, if you understand why. It turns into a war if a VP just picks the prettier graph.

## Synthetics: "is it up, from here?"

A probe in Virginia fetching `/health`, or rendering `/checkout`, every minute will catch an expired certificate, a DNS failure, or a region that's empty of customers at 3 a.m.

It won't notice that Android Chrome on a slow mobile connection in another country can't finish loading the main content. Probes also tend to have warm caches, fast corporate networks and no ad blockers: the opposite of a first-time user.

Use synthetics for:

- availability SLOs with a clear location ("HTTP 200 from this edge");
- multi-step journeys you control, like login, search, then product page, using test accounts;
- regression checks in CI on a lab device.

## RUM: a survey, not a census

RUM data is biased by sampling, consent rules, ad blockers, and apps that crash before they can send their timing beacon. A 2% sample tilted towards power users will look faster than reality. Still, field data, from Chrome's CrUX dataset or your own beacons, is the only way to see how responsive your site is (INP) on real devices.

Use RUM for:

- percentiles by country, device type and URL pattern;
- linking a release to a slowdown in the field;
- finding the page that's actually slow, not the one your synthetic script happens to test.

## One SLO, two signals

A sensible pattern:

- **Availability** comes from synthetics. You need a page when **nobody** can buy anything.
- **Latency** comes from RUM: the p75 or p95, filtered to the devices that matter to the business, perhaps excluding your own office IPs.

When the two disagree, write the explanation as a sentence: "Synthetics still pass because Virginia is fine, but RUM p75 LCP in Asia-Pacific got 400 ms worse after we shipped a 2 MB hero image." That sentence is your monitoring working as intended.

Never average RUM and synthetics into one number. You'll hide both stories.

If you can only afford one: for a product with almost no users yet, start with synthetics, and add RUM once you have enough traffic not to over-read a handful of sessions. If you already have traffic, start with RUM and keep synthetics as the night watch.

## A worked example

- **Checkout availability SLO:** 99.9% of synthetic checkout journeys, run from two regions, finish in under 8 seconds. Failures page on-call.
- **Product SLO:** RUM p75 Largest Contentful Paint on `/checkout`, mobile only, excluding staff IPs, stays under 2.5 seconds. It's reviewed weekly.

A release ships a new font. Synthetics in Virginia stay green, on a cached edge with broadband. RUM p75 LCP on mobile in Brazil gets 600 ms worse. You revert the font, not the health check.

Make synthetics use the same URL patterns as real users, including query parameters that change cache keys. A probe that only ever hits `/` will never see a broken `/checkout?step=2`.

## Common mistakes

- **Consent banners** that block RUM until a click, so the slowest first-time visitors are under-counted.
- **Synthetics sharing one production login** and one cart, so they fight over stock.
- **Averaging desktop and mobile RUM,** which hides a mobile regression.
- **Using CrUX as a release gate** for a same-day hotfix. It lags by days.
- **Counting single-page-app route changes as new page views,** which inflates visits and makes durations look better.
- **Ignoring ad-blocker bias.** Blockers drop beacons from exactly the users who also have the most extensions slowing their pages, so the data looks optimistic.
- **A single-region broadband synthetic,** green while RUM shows mobile pain.
- **Chasing RUM outliers** from webviews you don't even support.
- **A synthetic script that never logs in,** so it never tests the paid path.

## When each is the wrong tool

Synthetics can't tell you whether the new recommendation carousel stutters on a mid-range Android. RUM can't page you when a region has zero traffic and a certificate expired. Neither replaces tracing for a slow API hidden behind a fast first paint.

If you have no users yet, don't buy an enterprise RUM suite; a few synthetics plus Lighthouse in CI are enough. If you already have good tracing and CrUX, a third vendor measuring INP again may just add dashboards. And if you can't collect beacons without personal data, RUM isn't an option yet. Use both, each for the questions it can actually answer.

## Checklist

- Availability pages come from synthetics, and field latency from RUM, never one blended number.
- RUM's sample rate, consent handling and bot filtering are documented.
- Synthetic journeys use test accounts, and check what the SLO describes.
- Disagreements get a written sentence (region, device, release), not a chart war.
