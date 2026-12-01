---
title: "Caching Strategies Every Backend Engineer Should Know"
slug: "caching-strategies-for-backend-systems"
description: "Cache-aside, read-through, write-through, write-behind, when each pattern fits, and the invalidation trade-offs nobody escapes."
publishedAt: "2026-07-15"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Caching
  - Performance
  - Databases
  - Backend Engineering
---

A cache is a small, fast copy of data you'd otherwise fetch from somewhere slower, usually the database. Used well, it's the cheapest way to make a backend faster. Used carelessly, it's where your strangest bugs come from, because now the same data lives in two places and they can disagree.

The patterns below are all simple. The real decision is which kind of wrongness you're willing to live with.

```flow
{
 "title": "Cache-aside on a product page",
 "metrics": [
  "Page load",
  "DB reads"
 ],
 "nodes": {
  "u": "👥 Shoppers@0,50",
  "app": "🖥️ App@36,50",
  "cache": "⚡ Redis@72,12",
  "db": "🐘 Database@72,88"
 },
 "steps": [
  {
   "t": "First visit: cache miss",
   "s": "The app checks Redis first. Nothing there yet, so it reads the product from the database and stores a copy with a TTL.",
   "go": [
    [
     "u>app: GET /product/42"
    ],
    [
     "app>cache: get"
    ],
    [
     "cache>app!: miss"
    ],
    [
     "app>db: SELECT"
    ],
    [
     "db>app: row"
    ],
    [
     "app>cache: set, TTL 10 min"
    ]
   ],
   "m": {
    "Page load": "80 ms",
    "DB reads": "1"
   }
  },
  {
   "t": "Next visits: cache hit",
   "tag": "result",
   "s": "Everyone else gets the copy from memory. The database isn't touched.",
   "go": [
    [
     "u>app"
    ],
    [
     "app>cache: get"
    ],
    [
     "cache>app: hit"
    ]
   ],
   "m": {
    "Page load": "+4 ms",
    "DB reads": "1"
   }
  },
  {
   "t": "The price changes",
   "tag": "problem",
   "s": "An admin updates the price in the database. Redis still holds the old one until the TTL runs out.",
   "go": [
    [
     "app>db: UPDATE price"
    ]
   ],
   "note": {
    "cache": "!old price"
   }
  },
  {
   "t": "Delete on write",
   "tag": "fix",
   "s": "After updating the database, delete the cache key. The next read misses and fetches the fresh price.",
   "go": [
    [
     "app>cache: delete key"
    ]
   ],
   "note": {
    "cache": "+empty"
   }
  },
  {
   "t": "The stampede",
   "tag": "problem",
   "s": "If a hot key expires during a sale, thousands of requests miss at once and all hit the database. Let one request refill it while others wait, or refresh slightly before expiry.",
   "go": [
    [
     "app>db!: 5,000 reads at once"
    ]
   ],
   "m": {
    "DB reads": "!5,000"
   },
   "k": "Caches make reads fast. The hard part is deciding when the copy is wrong."
  }
 ]
}
```

## Cache-aside: the app does the work

This is the one most teams use. The application checks the cache first. If the data isn't there (a **miss**), it reads from the database and saves a copy in the cache for next time.

```python
def get_product(product_id: str) -> Product:
    cached = cache.get(f"product:{product_id}")
    if cached is not None:
        return Product.from_json(cached)

    product = db.products.find(product_id)
    cache.set(f"product:{product_id}", product.to_json(), ttl=300)
    return product
```

Why it's popular: only data someone actually asked for ends up in the cache, and if the cache goes down, your app just gets slower instead of breaking.

What it costs you: a miss takes three trips (cache, database, cache again), and after someone updates the data, the cache keeps serving the old version until its timer runs out (the **TTL**, time to live) or you delete it.

## Read-through and write-through: the cache does the work

With **read-through**, the app only ever talks to the cache. On a miss, the cache itself fetches from the database. **Write-through** is the same idea for writes: you write to the cache, and the cache saves to the database before saying "done".

The good part is that the cache and the database always agree. The price is that every write now waits for both systems, and a brand-new cache is still empty at the start, just like cache-aside. Pick this when reads must never show old data and your caching tool supports it out of the box.

## Write-behind: answer now, save later

With **write-behind** (also called write-back), the cache says "done" as soon as it has the new value and saves to the database a bit later, often in batches.

Writes become very fast and sudden spikes get smoothed out. The catch is serious: for a short time the cache holds data the database has never seen. If the cache crashes at that moment, writes you already confirmed are gone. Only use it for data you can afford to lose, like view counts or "online now" status, or put a durable queue between the cache and the database.

## When does the cached copy stop being used?

Every pattern eventually hits this question. You have three main answers:

- **Let it expire (TTL).** The simplest and most honest option. A short TTL means data is never too old, but the cache also saves you less work.
- **Delete it when you write.** Data is almost never stale, but every piece of code that writes now has to know about the cache. Miss one place and nobody notices until a customer complains.
- **Delete it from an event.** The database publishes "this row changed" and a listener clears the cache. Writers stay simple, but you've added new moving parts, and for a moment the cache is still behind.

There's a classic race with cache-aside. You delete the key, then update the database. In between, another request misses, reads the *old* row and puts it back in the cache. Common fixes are keeping a short TTL as a safety net anyway, or putting a version number in the key so an old copy can't overwrite a newer one.

## The stampede problem

Picture a Big Billion Days sale. The cache entry for the most popular phone expires, and in that instant thousands of requests all miss together and hit the database at once. That's a **cache stampede**. Fixes, from easiest to most work:

1. **Add jitter to TTLs.** Give each key a slightly random expiry so they don't all die at the same moment.
2. **Let one request refill it.** The first request loads the data; the others wait for that one result instead of all going to the database.
3. **Serve the old value while refreshing.** Keep handing out the slightly stale copy while a single background job fetches the new one.

## Choosing quickly

| Situation | Reach for |
| --------- | --------- |
| Mostly reads, a little staleness is fine | Cache-aside + TTL |
| Reads must always match the database | Read-through / write-through |
| Huge write volume, losing a few is OK | Write-behind |
| A few very popular keys | One-request refill + jittered TTLs |

Every caching choice is really a choice about how stale your data is allowed to be. Decide that first and the pattern usually picks itself.

## A worked example

Say you cache user profiles. On a miss you load from the database and store it for 60 seconds plus a few random seconds of jitter. When a user edits their profile, you update the cache too (write-through), since that code is yours anyway. The key looks like `user:{id}:v2`, so when you change the profile's shape you bump `v2` to `v3` and old entries are simply ignored. If a key is popular, a per-key lock makes sure only one request reloads it.

Watch two numbers together: the hit ratio, and how many queries still reach the database. The hit ratio alone can look great while you're happily serving an old account balance.

## How it goes wrong

- Cache-aside with no TTL and no invalidation, so stale data lives forever.
- Caching errors, so a "not found" sticks around long after the item exists.
- Building keys from raw query strings, so the number of keys explodes.
- Treating Redis as a second source of truth.
- A cache TTL shorter than your replica lag, so you refill the cache from a replica that hasn't caught up.
- No jitter, so popular keys expire together.
- Caching a personalised page under a shared key, so one user sees another user's data.

## When not to add a cache

If your database is local and the data already fits in its memory, a cache may only add bugs. Don't cache data from transactions that haven't committed. In event-sourced systems, build a proper read model instead of a loose Redis blob. A slow full-table scan needs a better query, not a cache. For tiny config that rarely changes, an in-memory map in your app is enough. And keep them separate: a CDN for public pages, an application cache for private data.
