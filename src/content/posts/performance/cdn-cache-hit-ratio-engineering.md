---
title: "CDN Cache Hit Ratio Engineering: The Number That Is Not a Vanity Metric"
slug: "cdn-cache-hit-ratio-engineering"
description: "What 'hit' means, why query strings and cookies destroy it, and how to design cache keys, TTLs, and origin shields on purpose."
publishedAt: "2026-08-21"
category: "Performance"
tags:
  - Performance
  - CDN
  - HTTP
  - Caching
sources:
  - title: "RFC 9111: HTTP Caching"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc9111"
  - title: "Cache-Control"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cache-Control"
---

A CDN's **cache hit ratio** is hits divided by hits plus misses at the edge, sometimes measured per layer: edge location, then a regional "shield".

Product people treat 95% as a grade on a report card. Engineers treat it as the result of three things: the **cache key**, the **TTL**, and how much requests vary.

- If every URL is unique, say because it carries `?session=`, the ratio is near zero and your origin server dies.
- If you cache personalised HTML that sets a cookie as public, you leak one user's page to another.

The number only means something once you've defined the key.

## The cache key is the product

By default, many CDNs include the full query string in the key. A tracking parameter like `utm_source` then splits the cache into thousands of copies of the same page. So:

- **Normalise the query string.** Ignore known tracking parameters, sort the rest, or drop the query string entirely for static files.
- **Use `Vary` carefully.** `Vary: Accept-Encoding` is correct. `Vary: Cookie` on a page that sets a session cookie effectively means "never cache this".
- **Separate static files from HTML.** Static files get long TTLs and immutable hashed names. HTML gets short TTLs, or caching inside the app with surrogate keys.

```text
bad key:  /app.js?cb=Math.random()
good key: /app.7f3a2c.js   Cache-Control: public, max-age=31536000, immutable
```

Don't send cookies to static hosts. Serve assets from a cookieless domain, or strip cookies at the CDN. `Authorization` headers usually force a miss, unless you've built a private caching design with signed URLs rather than public edge caches.

## TTLs, serving stale, and origin shield

- **Short TTLs can still help** at high traffic if revalidation is cheap, using `ETag`s.
- **`stale-while-revalidate`** lets the edge keep serving the old copy while one request fetches a fresh one from the origin.
- **An origin shield**, a regional cache layer, merges a thundering herd of misses into a few requests.

On purging: wiping everything with `/*` after every deploy is a great way to DDoS yourself. Hashed filenames mean you don't need to purge at all.

Measure hit ratio **by status and by path prefix**, not as one global average. APIs under `/v1/` might rightly sit at 10%, while `/static/` should be 99%. A blended 70% can hide a broken static config.

## Measuring it properly

Use the CDN's own analytics, not a single `curl`. Compare the **byte** hit ratio with the **request** hit ratio, since one large video counts very differently from a tiny CSS file. And remember that a miss answered with a `304 Not Modified` isn't the same as the origin rendering a full page.

RFC 9111 defines `Cache-Control` and `Vary`. Then list your top 20 missed URLs. If they differ only by junk query parameters, you don't have a capacity problem. You have a key problem, and the hit ratio is telling you the truth.
