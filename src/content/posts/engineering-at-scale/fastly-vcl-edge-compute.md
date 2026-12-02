---
title: "Fastly VCL: The Edge as a Programmable Cache, Not a Folder of Files"
slug: "fastly-vcl-edge-compute"
description: "How Fastly exposed Varnish Configuration Language so request routing, caching, and synthetic responses could run in POP memory close to the user."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Fastly"
tags:
  - Engineering at Scale
  - Fastly
  - CDNs
  - Edge Computing
sources:
  - title: "VCL"
    publisher: "Fastly"
    url: "https://www.fastly.com/documentation/guides/vcl/"
  - title: "Varnish"
    publisher: "Varnish Software"
    url: "https://varnish-cache.org"
---

Classic CDNs did one of two things: host files you uploaded, or cache GET URLs for a TTL.

Fastly's bet was **Varnish at the edge**. When a request hits a point of presence (POP), **VCL** (Varnish Configuration Language) decides:

- whether to look the object up in the cache,
- whether to **pass** the request straight to origin,
- how to compute the **cache key**,
- whether to **synthesize** a response without touching a backend at all.

That turned the CDN into a **programmable proxy**. Engineers could A/B test, route by geography, shield origins, and normalize URLs **in the POP**, instead of in every application.

**Compute** (WASM) later extended what can run at the edge. But VCL is still the cache-control language for a lot of Fastly configurations.

## The hash is the product

`vcl_hash` defines the **cache key**.

- **Forget a header that changes the response** (a cookie, `accept-language`), and you'll serve someone the wrong page.
- **Include a noisy cookie**, and you fragment the cache to dust.

Fastly's clustering tries to make **one node in each POP own each object**.

**Shielding** designates an inner POP that collapses origin requests, so a storm of misses doesn't become N POPs times your origin.

**VCL is a state machine.** Its subroutines (`recv`, `miss`, `hit`, `fetch`, `deliver`, `error`) are the states.

`return(pass)` versus `return(lookup)` is the difference between a personalized API and a cache.

**Stale-while-revalidate** and **stale-if-error** are first-class, because origins die, and Fastly would rather serve something slightly old than nothing.

## The constraints *are* the language

VCL isn't a general-purpose app server. Time and memory per request are **bounded**. That's exactly why it's safe to run on every request at a POP.

Teams that try to write a business app in VCL hit the walls:

- no long loops,
- careful regexes only,
- limited backend logic.

Fastly's later **Compute** products exist for heavier code, with different isolation.

Mixing the two without a clear split creates **two sources of routing truth**. A sensible split: VCL for cache policy, Compute for personalized HTML.

## How programmable CDNs go wrong

**Hashing on tracking parameters.** A VCL deploy hashes on `req.url` including a tracking query string. The hit ratio collapses, and the origin melts.

The fix: normalize query strings, and make **hit ratio and origin offload** the first metrics you watch after a deploy.

**Cookie logic in the wrong order.** Cookie logic with `set req.http.Cookie` that accidentally passes all authenticated traffic. Or worse, caches an authenticated page because cookies were stripped too late. **Order of operations in VCL is load-bearing.**

**Error pages that hide outages.** A synthetic error page that hides origin 5xx errors, so nobody gets paged, and you don't know you're down. Log the origin's status.

**Backtracking regexes.** A regex that backtracks on URLs burns CPU across a whole POP. Keep patterns simple.

**Misconfigured shields.** A misconfigured shield can send Europe to a US shield, adding 80 ms to every miss.

**Host-header mistakes.** Keep origin `Host` headers and TLS names explicit. A clever VCL that rewrites `Host` wrongly will cache one tenant's HTML under another tenant's key. Multi-tenant edges fail that way first.

Some habits that help:

- Treat VCL like production code: review it, test it in a cloned service, and canary a POP if you can.
- Borrow the **cache-key design** even on CloudFront-style systems: list every header the response varies on.
- Don't cache POST.
- Don't put secrets in VCL comments visible to too many people on the account.

## What to take away

- Make the cache key explicit: vary on what changes the response body, and ignore what doesn't.
- Shield origins, so a global miss doesn't become a thundering herd.
- Use stale-if-error. An empty error page from the edge is still an outage.
- Review edge configuration like application code, with hit ratio as the test.
