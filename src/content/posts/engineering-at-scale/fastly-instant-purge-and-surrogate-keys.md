---
title: "Instant Purge and Surrogate Keys: Fastly's Answer to 'TTL of 0 or Wait an Hour'"
slug: "fastly-instant-purge-and-surrogate-keys"
description: "How Fastly surrogate keys tag cache objects so a CMS publish can purge a graph of pages in seconds instead of waiting out a long TTL."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Fastly"
tags:
  - Engineering at Scale
  - Fastly
  - CDNs
  - Caching
sources:
  - title: "Purging"
    publisher: "Fastly"
    url: "https://www.fastly.com/documentation/guides/full-site-delivery/purging/"
  - title: "Surrogate keys"
    publisher: "Fastly"
    url: "https://www.fastly.com/documentation/guides/full-site-delivery/caching/working-with-surrogate-keys/"
---

Caching has a basic tension:

- **Long TTLs** make a CDN cheap, and make editors furious, because updates don't show up.
- **Short TTLs** make editors happy, and make origin bills and latency worse.

Fastly's **surrogate keys** resolve that tension.

1. Each cached object is tagged with one or more keys (an article ID, a template, "all-css") in a `Surrogate-Key` header.
2. A **purge API** then drops every object carrying that key, across the whole fleet of edge locations, **in seconds**.

**Instant purge** is why you can cache HTML for a long time, and still publish. It's also a way to purge your entire site with one mistaken key.

## Keys form a graph

A product page might carry `product-123`, `category-shoes` and `inventory`.

- A **price change** purges `product-123`.
- A **sale banner** might purge `category-shoes`.

Designing keys is **data modelling**:

- **Too few keys**, and you over-purge. The hit ratio dies.
- **Too many unique keys**, and the purge index is huge, and you *still* miss a relationship, like the homepage module that embeds the product.

**Soft purge** (mark as stale, keep serving while revalidating) is kinder than a hard purge for popular URLs.

**Purge-all** exists, and it's a panic button. It's also how you DDoS yourself, by sending the whole world to your origin at once. Ban it for most roles.

## Propagation and consistency

"Instant" applies across Fastly's fleet. But **browsers and other downstream caches** still have their own TTLs.

- `Cache-Control` for browsers should be **shorter**, or use validation.
- `Surrogate-Control` can be **longer**, for the CDN.

Mix them up, and you'll purge Fastly while Chrome keeps showing the old article.

**Authentication of the purge API is production access.** A leaked token is a cache-clearing weapon, and potentially an origin-melting one.

## How keyed purging goes wrong

**Forgotten keys.** A deploy forgets to emit `Surrogate-Key` on a new template. Purging does nothing, so the team "fixes" it with purge-all.

The fix: a CI check that HTML responses include the keys the CMS thinks it owns.

**A key per user.** A key per user on a "personalized" page that's actually cacheable per user. That means millions of keys, no sharing, and purging `user-*` empties the whole cache.

Personalization and surrogate keys fight. Use ESI, Compute, or uncached holes in the page instead.

**Purge bursts.** A catalogue import of 50,000 products fires a burst of purges. If everything is popular, origin storms follow, even with keys. Pace the purges, or use soft purge plus serving stale.

**Races.** You purge, and a fetch arrives before the object is gone everywhere. A rare reader sees old, then new, then old again. For most CMSs that's fine. For **legal takedowns**, verify.

**Over-powered dictionaries.** Dictionary-based key maps that editors can update without a VCL deploy are helpful. But a dictionary that can list `all` as a key is still a purge-all. Audit who can write to dictionaries.

**Old key schemes.** When templates change, version the key scheme, so leftover keys from last year's CMS don't silently do nothing.

Surrogate keys are worth borrowing even if you only have Redis: **tag entries, and drop them by tag**.

Don't use a 5-second TTL as a permanent substitute for invalidation.

Measure purge latency, and origin request rate after a publish. If origin traffic after a publish equals your entire site, your keys were too coarse.

## What to take away

- Tag cached objects with the IDs of whatever can invalidate them, and purge by tag, not by guessing URLs.
- Keep browser TTL and CDN TTL separate. An instant CDN purge doesn't empty Chrome's cache.
- Forbid purge-all except as a break-glass action, and pace bulk purges.
- Soft-purge popular objects, so a publish isn't a DDoS on your origin.
