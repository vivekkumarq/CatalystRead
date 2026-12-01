---
title: "CDNs Are More Than Static Asset Caches"
slug: "cdns-beyond-static-assets"
description: "CDNs now run edge compute, cache dynamic responses, and shield origin from thundering herds, far more than a cache for static files."
publishedAt: "2025-07-24"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Networking
  - Performance
  - Cloud Infrastructure
---

A **CDN** (content delivery network) is a set of servers spread around the world that keep copies of your content close to users. Most teams know CDNs for serving images and JavaScript files quickly, and many still think that's all they do. Modern CDNs can also run your own code near the user, and using them only as a file cache leaves a lot of speed and protection unused.

## Caching API responses too

Images and scripts are easy to cache because they don't change for a given URL. Dynamic responses can be cached too, with shorter and more careful rules. A product list API that changes every few minutes is a perfectly good candidate with a short cache time plus a purge when products change. It doesn't have to be "never cache" by default.

```text
Cache-Control: public, max-age=30, stale-while-revalidate=120
```

`stale-while-revalidate` is underused. It tells the CDN to serve the cached, slightly old copy straight away while it fetches a fresh one in the background, so users never wait on the slow path, even for content that changes.

## Running code at the edge

Most big CDNs now run code at their edge locations: Cloudflare Workers, Lambda@Edge, Fastly Compute. The CDN becomes the first step of your application, not just a cache in front of it. Common uses:

- **A/B tests and feature flags.** Decide which version a user gets at the edge, so experiments don't add a trip to your server.
- **Checking login tokens.** Reject missing or expired tokens at the edge, so your servers never see traffic that was going to be refused anyway.
- **Rewriting requests and responses.** Change headers, or redirect by country or device, without deploying your app.

```javascript
// Edge worker: reject unauthenticated requests before origin sees them
addEventListener('fetch', event => {
  const token = event.request.headers.get('Authorization');
  if (!isValidToken(token)) {
    event.respondWith(new Response('Unauthorized', { status: 401 }));
    return;
  }
  event.respondWith(fetch(event.request));
});
```

## Origin shielding

Your own server, the **origin**, can end up busier because of a CDN, not less. Say a popular file isn't cached anywhere yet. A hundred edge locations each miss at the same moment and send a hundred identical requests to your server.

**Origin shielding** fixes this. One edge location, usually the one closest to your server, becomes a middle layer that every other edge has to go through on a miss. It merges those hundred identical requests into one. Without it, a CDN can amplify a traffic spike instead of absorbing it.

## Security comes with the position

Because the CDN sits in front of every request, it's a natural place to absorb DDoS attacks, run firewall rules (a WAF) and filter bots. That kind of capacity and detection would be expensive to build yourself, but it's often included or cheap at the CDN, which already sees traffic patterns across many customers.

## Think of it as a layer, not a file server

Treat the CDN as a real part of your architecture. Ask three questions: what should be cached, and for how long? What can be decided at the edge instead of on your servers? What protection do your servers get just by not being exposed directly? Teams that only ever configure it for `/static/*` pay for a CDN and use a fraction of it.

## A worked example

A news article's HTML is cached at the edge with `s-maxage=60` and `stale-while-revalidate=600`, varying only on `Accept-Encoding`. A public price API (`GET /public/prices`) is cached for 5 seconds, with a cache key that ignores cookies. Publishing an article calls the CDN's purge API. HTTPS and the firewall are handled at the CDN. Your real-user monitoring records whether each response was a `HIT` or a `MISS`.

Pages for logged-in users aren't cached at all, unless the cache key includes a user group you fully understand.

## Common mistakes

- Caching a response that sets a cookie, so users end up sharing a session.
- A cache key that's too broad, so personalised pages get shown to the wrong people.
- A cache key that's too narrow, with every query string a new key, so your server still melts.
- Purging a URL but forgetting its encoded variants.
- Setting `no-store` on everything "to be safe".
- Caching error pages for hours.
- A CDN that buffers server-sent events or WebSockets and breaks them.
- Having a purge API that nobody has practised using before a bad deploy.
- Origin shielding switched off, so a burst of misses takes the origin down.

## When a CDN won't help

Private dashboards full of per-user data belong at your server, with an app-level cache if you need one. A CDN can't hide a 2-second origin when every request is unique. It isn't a database, and POST requests can't usefully be cached. And for numbers that must be exact, like stock levels, don't serve them from a 60-second edge cache without a disclaimer or a live update on top.
