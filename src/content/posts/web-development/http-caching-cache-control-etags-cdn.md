---
title: "HTTP Caching: Cache-Control, ETags, and CDN Interplay"
slug: "http-caching-cache-control-etags-cdn"
description: "How Cache-Control directives and ETags interact with browser and CDN caches, and where each layer disagrees in ways that cause stale content bugs."
publishedAt: "2026-07-07"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - HTTP
  - Caching
  - CDN
  - Web Performance
---

Most "why is the old version still showing?" bugs come from one of two things: a cache header nobody set on purpose, or two caches disagreeing about who is in charge. The browser, the CDN and any reverse proxy each keep their own cache with their own rules. `Cache-Control` is the one header meant to control all of them, but only if you use it correctly.

## The main directives

```
Cache-Control: public, max-age=31536000, immutable
```

- `max-age` is how long, in seconds, the response stays fresh.
- `public` lets any cache store it, including shared caches like a CDN.
- `immutable` tells the browser not to check again even when the user refreshes. Without it, browsers send a "has this changed?" request on a hard refresh, whatever `max-age` says.

Use this combination for static files with a content hash in the name, like `app.a3f9c1.js`. Every deploy creates a new file name, so caching the old one forever is safe.

For anything that can change while its URL stays the same, like an HTML page or an API response, `max-age=0` on its own isn't enough. Use:

```
Cache-Control: no-cache
```

The name is misleading. `no-cache` does not mean "don't cache". It means "you may keep a copy, but check with the server before using it". If you really want nothing stored, for example for private per-user data, use `no-store`.

## ETags: checking without downloading again

An `ETag` is a fingerprint of the response. Next time, the browser sends it back in an `If-None-Match` header. If the fingerprint still matches, the server replies `304 Not Modified` with no body:

```
Request:  If-None-Match: "33a64df551"
Response: HTTP/1.1 304 Not Modified
```

This is what makes `no-cache` cheap. The copy stays in the cache, and each use costs one small round trip to confirm it's current, instead of a full download. Also send `Last-Modified` as a backup, because some proxies and CDN setups strip ETags.

## When the CDN and the browser need different rules

A CDN edge server has its own cache. By default it follows the same `Cache-Control` header, but you can give it separate instructions:

```
Cache-Control: public, max-age=60, s-maxage=86400
```

`s-maxage` only applies to shared caches like the CDN, and overrides `max-age` there. Browsers ignore it and use `max-age`.

In this example, the CDN keeps the page for a day, while each browser checks every minute. That's a common setup for content that changes now and then: a slightly stale browser copy is fine, but you don't want every CDN miss to hit your origin server.

## The purge gap

Even with `s-maxage` set right, if you change content before its time is up, you have to purge (clear) it from the CDN yourself. Most providers offer an API or dashboard button for this.

Teams that don't add a purge step to their deploy usually end up doing one of two bad things:

- setting a very short `max-age`, which wastes most of the cache's benefit, or
- shipping updates that silently don't show up until the old copies expire.

If your deploy changes content at a fixed URL, add a purge call to the same deploy pipeline. Shortening the cache time just hides the problem.

## Vary: the header people forget

If a response changes based on a request header, such as `Accept-Encoding`, `Accept-Language` or something tied to login, the `Vary` header tells caches to store a separate copy for each value. Forget it, and a CDN can serve one user's compressed or translated page to someone else entirely.

## A real way this goes wrong

- HTML that shows the user's name is sent with `Cache-Control: public`.
- ETags are generated from timestamps, so they never match and every request downloads the full page.
- The CDN ignores `Vary: Cookie` and serves one user's page to another.

The root mistake is caching personalized responses. The fix:

- Use `private` or `no-store` for anything personalized.
- Give hashed static files a long cache time.
- Use a CDN setup that respects `Vary`, or splits the cache by user.

Also check for old CDN rules. A page rule that says "cache everything" will override your origin's headers. Review those rules the same week you ship new headers. Then test with a logged-in request and a logged-out one. If those two can ever share a cache entry, you have a privacy incident, not a performance win.

## When caching is the wrong fix

- Don't use HTTP caching to hide a slow query that really needs a database index.
- If you can hash the content, a hash makes a better ETag than a timestamp.
- Don't cache POST requests.
- Cache files that never change aggressively, and be careful with HTML.
