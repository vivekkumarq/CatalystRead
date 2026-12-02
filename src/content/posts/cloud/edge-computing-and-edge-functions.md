---
title: "Edge Computing and Edge Functions: What They're Actually Good For"
slug: "edge-computing-and-edge-functions"
description: "Edge functions promise lower latency by running closer to users, but they come with real constraints on runtime and state. Here's where they genuinely help."
publishedAt: "2025-12-01"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Edge Computing
  - Cloud
  - Serverless
  - Performance
trending: true
---

Edge computing is often sold as a free speed boost: run your code closer to the user, and everything gets faster. The reality is narrower, and more interesting.

Edge functions run in a much more limited environment than a normal regional server. Only some kinds of work really benefit from being close to the user, not "any backend code you currently run centrally."

## Why being close helps some things and not others

Network delay between a user and a server mostly depends on physical distance and how many round trips are needed.

An edge function running 15 ms from the user, which finishes the request in 20 ms, really does beat a regional server 150 ms away. But only if the work doesn't need a round trip back to a central database or origin server. That extra trip wipes out most of the gain.

```javascript
// Genuinely edge-appropriate: no origin round trip needed
export default {
  async fetch(request) {
    const country = request.cf?.country;
    if (country === 'IN') {
      return Response.redirect('https://example.com/in', 302);
    }
    return fetch(request);
  },
};
```

Good fits for the edge need nothing beyond what's already in the request:

- routing users by location,
- assigning A/B test groups,
- changing request headers,
- personalizing static assets.

## The real limits of edge functions

Most edge runtimes (Cloudflare Workers, Vercel Edge Functions, Lambda@Edge) deliberately don't run full Node.js. They use a V8 isolate or something similar. That means:

- no filesystem access,
- strict limits on CPU time,
- many npm packages that assume Node won't work.

```javascript
// This fails in most edge runtimes — no filesystem access
import fs from 'fs';
const config = fs.readFileSync('./config.json'); // throws
```

**Database access is the bigger limit.** A normal pooled Postgres connection doesn't work well from thousands of short-lived edge functions spread around the world. So edge code usually talks to the database through an HTTP-based driver, or uses a globally distributed database built for this pattern:

```javascript
// Edge-compatible: HTTP-based driver instead of a raw TCP connection pool
import { neon } from '@neondatabase/serverless';
const sql = neon(process.env.DATABASE_URL);
const rows = await sql`SELECT * FROM products WHERE id = ${productId}`;
```

## Caching at the edge versus computing at the edge

A lot of what looks like an "edge computing" win is really **edge caching**: serving a response that was already computed, from a server near the user. That's a much older and better-understood technique than running your own code at the edge.

```
Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400
```

`stale-while-revalidate` lets the edge serve a slightly old cached copy instantly, while it fetches a fresh one in the background. For content that doesn't need to be perfectly fresh on every request, this often gives a bigger speed-up than moving code to the edge at all, with none of the runtime limits.

## Matching the work to the model

Edge functions are worth their complexity for logic that is latency-sensitive, stateless and only needs the current request:

- checking auth tokens,
- routing based on headers,
- light personalization,
- image transformation.

They're a poor fit for heavy computation, large in-memory models, or anything that keeps calling a central database. There, the limited runtime and cold starts work against the very speed you moved to the edge for.

The right way to think about it isn't "move everything to the edge". It's "find the small slice of logic that really only needs the request, and leave everything else where central infrastructure already does it well."

## A real way this goes wrong

A team moves session checking into an edge function "to be fast". But the session store was never replicated, so the function calls the origin database on every request. The slowest responses get *worse* than before, and a region-specific bug logs users out only in Asia-Pacific.

Another team's edge rewrite caches HTML along with a `Set-Cookie` header, and serves one user's personalized page to others.

The root mistakes: putting logic at the edge without putting its data there too, and caching what must never be cached. The edge is for work that can be cached or split up by location, with a clear plan for keeping data consistent.

## When the edge is the wrong place

- Long-running jobs or heavy CPU work.
- Anything that needs a long-lived connection to one specific server.
- Your monolith's business rules.
- Hiding an origin server that can't scale.

For many products, one region plus a CDN for static files is enough. Try it in staging with realistic traffic first. If the benefit doesn't show up there, ship a smaller version you can undo in one deploy.

Use the edge for fast, mostly stateless decisions and for cache hits.
