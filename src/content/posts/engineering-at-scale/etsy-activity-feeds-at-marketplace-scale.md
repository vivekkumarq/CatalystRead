---
title: "Activity Feeds at Etsy: Fanout for a Marketplace That Never Stops Listing"
slug: "etsy-activity-feeds-at-marketplace-scale"
description: "How Etsy built activity and following feeds when millions of shops produce events and naive fanout would melt the write path."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Etsy"
tags:
  - Engineering at Scale
  - Etsy
  - Distributed Systems
  - Data Engineering
sources:
  - title: "Code as Craft"
    publisher: "Etsy"
    url: "https://www.codeascraft.com"
  - title: "Activity feeds"
    publisher: "Etsy"
    url: "https://www.codeascraft.com/blog"
---

A marketplace feed looks like a social network, until you count the **fan-out**.

Etsy buyers follow shops, searches and people. Shops list items, relist them, run sales, and post about a new print.

There are two naive approaches, and both fail:

- **Push**: write every event into every follower's inbox when it happens. A popular shop then becomes a write-amplification incident.
- **Pull**: compute the feed only when it's read, by scanning everyone the user follows. A user following thousands of shops waits on a scatter-gather that can't possibly feed a mobile homepage in time.

Etsy's feed engineering (discussed in various eras of its Code as Craft blog, alongside its PHP, MySQL and queue stack) is the same **push-versus-pull** problem Twitter made famous, with marketplace-shaped events.

## Events aren't tweets

A new listing, a favourite, a sale ending, a shop announcement: these have **different urgency**, and **different spam profiles**.

Collapsing "this shop listed 40 variants of the same mug" into **one story** is a product requirement, not just a storage optimization.

The feed also has to respect **privacy and policy**. A suspended shop should vanish immediately, not linger in a materialized inbox until a TTL expires.

Etsy had the usual ingredients:

- a write-ahead log of events,
- workers,
- Redis or memcached for hot timelines,
- MySQL for durability, in earlier designs.

The interesting choice is **which follows are push, and which are pull**:

- **High-follower shops** use pull, or a hybrid.
- **Small shops** can push.

That heuristic is how you survive a celebrity shop without building a completely different product.

## Caching a homepage that's never the same twice

The logged-in homepage is a feed, plus recommendations, plus ads, plus returns driven by email. Caching the **whole page** is wrong.

The game is caching **per-user feed segments**, with a short TTL.

- **Following a new shop** shouldn't mean rebuilding the world. The new shop can be spliced in.
- **When a followed shop lists something**, the push path updates the inboxes that exist, and the pull path picks it up on the next merge.

**Backfill is the silent killer.** A user who hasn't opened the app for a month shouldn't trigger a replay of a million events.

Bound the lookback. Drop or compact old stories. Activity feeds aren't compliance ledgers.

## How marketplace fan-out goes wrong

**Workers fall behind.** The worker pool falls behind during a holiday burst of listings. Feeds go quiet while the rest of the site is on fire in the other direction. Users decide "Etsy is down", because their homepage is stale.

The fix:

- separate feed workers from checkout workers,
- shed load by skipping low-priority story types,
- show a **freshness watermark** in the UI.

**Notifications on the same path.** If email and push notifications share the same fan-out path as the in-app inbox, you'll page people with noise, and get marked as spam. Different channels need different thresholds.

**Duplicate stories from retries.** Retries without idempotent event IDs make a shop look manic. Put dedupe keys on the inbox write.

**Follows stored with listings.** Follow edges need their own scaling plan. Storing follows in the same table as listings is how a follow storm locks up commerce.

**Pull-path timeouts.** If you pull at read time, budget tail latency for the slowest shop's recent events. A timeout that drops the one shop the user actually cares about is a ranking bug.

**Unrealistic celebrity tests.** Test celebrity shops in staging with realistic follower counts, not 50 fake users.

**Slow unfollow and block.** Unfollow and block must be fast paths. A story still sitting in a materialized inbox after a block is a trust incident.

## What to take away

- Use hybrid fan-out: push to small audiences, and pull (or hybrid) for celebrities, based on follower count.
- Collapse and rate-limit story types, so a bulk listing becomes one row, not forty.
- Bound the lookback, and compact. Feeds aren't archives.
- Keep feed processing away from money paths, and give the UI a freshness signal when you shed load.
