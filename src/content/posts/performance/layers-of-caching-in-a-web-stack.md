---
title: "The Layers of Caching in a Web Stack"
slug: "layers-of-caching-in-a-web-stack"
description: "Browser, CDN, application, and database caching each solve a different problem and fail differently, knowing which layer to reach for matters."
publishedAt: "2024-12-02"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Caching
  - Web Architecture
  - Backend
---

A request to a modern web app can pass through four or five separate caching layers before it reaches any application code. Each layer solves a different problem and fails in a different way.

Treating "add caching" as one decision, rather than a choice between layers, is how teams end up with a Redis cache in front of data that barely changes, and no browser caching at all on files that never change.

## Browser and CDN: caching that never touches your server

The cheapest request is one that never reaches your infrastructure.

**Browser caching**, controlled by `Cache-Control` headers, keeps static files like JavaScript bundles, images and fonts on the user's own machine, so repeat visits skip the network entirely.

Content-hashed filenames, like `app.a3f9e1.js`, make long and aggressive cache lifetimes safe. A new deploy produces a new filename, so you never need to invalidate the old one.

```
Cache-Control: public, max-age=31536000, immutable
```

A **CDN** extends the same idea to first-time visitors, by caching copies at edge locations close to them. It's useful for more than static files. API responses that are the same for every user, like a product catalogue or public content, are good CDN candidates too, as long as you decide deliberately how long staleness is acceptable.

## Application caching: the layer that needs the most care

This is what people usually mean by "add caching": an in-memory or Redis cache between your code and a slower data source. It's also the layer with the most ways to go wrong. Unlike browser and CDN caching, it holds data that **changes**, so invalidation is now your problem.

```javascript
async function getUser(id) {
  const cached = await redis.get(`user:${id}`);
  if (cached) return JSON.parse(cached);

  const user = await db.query("SELECT * FROM users WHERE id = $1", [id]);
  await redis.set(`user:${id}`, JSON.stringify(user), "EX", 300);
  return user;
}
```

Design for the staleness that would surprise someone. A five-minute TTL on a user's display name is invisible; a five-minute TTL on their account balance is a support ticket. So pick each TTL based on how bad it would be for **that** data to be wrong for that long, not one default for everything.

For anything where users would notice stale data, **invalidate on write**: delete or update the cache entry when the underlying data changes. That's more reliable than waiting for the TTL to expire.

## Database caching: the layer you get partly for free

Databases cache heavily on their own: query plans, a buffer pool holding busy pages in memory, and, in many systems, results for identical repeated queries. You rarely manage this layer directly, but it's worth understanding, because it explains a confusing pattern.

A query that's slow the first time and fast every time after isn't necessarily well optimised; it might just be **warm**. If you benchmark a query only after running it several times, you can hide a real problem that will come back after a cache eviction or a database restart.

## Choosing the right layer

The layers work together, but they aren't substitutes for each other:

- **Many users making the same identical requests?** CDN caching fixes it with the least operational effort.
- **A slow query behind personalised data?** Application caching is the right tool, and the invalidation problem comes with it.
- **A query that's slow even when the database cache is warm?** No caching upstream will fix that. The query, or the schema underneath it, needs work.

Reaching for Redis before ruling out the cheaper layers often adds operational complexity for a problem a `Cache-Control` header would have solved.

## A real way this goes wrong

The browser cache, the CDN, Redis and the ORM's cache all hold a product's price. A price correction only updates Redis, so users see four different prices depending on which path their request took. There's no single key that invalidates them all.

The mistake is several caches with no single source of expiry. Prefer fewer layers, use versioned keys, and have a purge procedure you can actually run at 2 a.m.

## When caching is the wrong fix

Don't add a cache layer to hide a 2-second query you could fix with an index. Never cache personalised HTML at the CDN. Add a layer only when you can name its key, its TTL, and how you'll clear it.
