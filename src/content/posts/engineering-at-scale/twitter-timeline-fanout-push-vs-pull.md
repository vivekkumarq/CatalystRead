---
title: "Twitter's Timeline Problem: Push, Pull, and the Celebrity Edge Case"
slug: "twitter-timeline-fanout-push-vs-pull"
description: "How Twitter combined fan-out-on-write and fan-out-on-read to keep timelines fast without letting celebrity accounts overwhelm the system."
publishedAt: "2025-11-07"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - Distributed Systems
  - Feeds
---

A **home timeline** is everything from the accounts you follow, merged into **reverse-chronological** order.

It sounds like a simple database query. **At Twitter's scale, it isn't.**

A home timeline has to load **in milliseconds**, **repeatedly**, for **hundreds of millions** of users, many of whom follow **hundreds or thousands** of accounts.

Querying and merging all that **at read time, for every request**, is far too slow to build a usable product on.

There are two basic strategies: **pull** and **push**.

## Pull: fan-out on read

Compute a user's timeline **when they open the app**:

1. Query recent tweets from **everyone they follow**.
2. **Merge** the results by time.
3. Return the page.

**The upside:**

- It's **simple**.
- It **never wastes work** on accounts nobody actually reads.

**The downside:**

- It's **slow exactly when it matters most**: at read time, on every request.
- It gets **worse** the more accounts a user follows. Each extra followee is **another source** to query and merge.

## Push: fan-out on write

Move the work to **write time**.

When a user tweets, **immediately write** that tweet into a **precomputed timeline cache** (commonly described as Redis-backed) for **every one of their followers**.

**Reads become cheap.** Just read your own **already-assembled** timeline.

**The cost moves to the write path**, in proportion to **follower count**.

- For the **vast majority** of accounts, with **modest** follower counts, that's a **fine** trade.
- For an account with **tens of millions** of followers, **one tweet** can trigger **tens of millions of cache writes** almost simultaneously.

That **fan-out storm** can **overwhelm the write path** if handled naively.

## A hybrid, not a single choice

Twitter's real architecture, as described in its engineering writing and conference talks about the timeline service, is a **hybrid** of both.

**Most accounts use push.** Their tweets are pushed into followers' **precomputed caches** immediately, keeping reads fast for the **common case**.

**Celebrity accounts use pull.** High-follower "**celebrity**" accounts are **excluded** from eager fan-out. Instead:

1. Their tweets are **merged in at read time** (a **pull**, applied **only** to the small set of high-fan-out accounts a user follows).
2. That's **combined** with the user's regular **precomputed** timeline.
3. Then the response is returned.

**Special-casing the outliers** (rather than optimizing for the average) shows up in other large feed systems too. **Facebook's News Feed** team has described similar push-versus-pull trade-offs for its own high-fan-out cases.

**The principle generalizes.** The right fan-out strategy depends on the **specific write and read amplification** for **each entity**. It's not one architectural decision applied uniformly to everyone.

## How timeline fan-out goes wrong

- **Push** writes a tweet into **many follower timelines** at write time.
- **Pull** computes on **read**.

The hybrid exists because **celebrities break push**, and **inactive users waste it**.

A mid-size version:

- **push** for **low-degree** users,
- **pull** for **high-degree** users,
- a **merge** at read time.

**Don't push a post to a million inboxes from a Rails callback.**

**Accounts that change class mid-incident.** A **viral account** classified as **push**, until it **crosses the threshold mid-incident**, leaving **half its followers in one world**.

Classification must be **stable**, or **dual-written** during a move.

**Deleted tweets that linger.** **Deletes and visibility changes.** A push timeline **still showing a deleted tweet** is a **trust incident**.

Either:

- **fan out deletes** at **higher priority** than new posts, or
- **pull the source of truth** on read for the **latest N** items.

**Storage multiplying.** **Unread counts and ranking layers** on top of fan-out **multiply storage**. **Cap timeline length.**

**Uncached pull.** **Pull-on-read without a cache** will **melt the tweet store** during a world event. Borrow a **cache of the merged view**, with a **short TTL**.

**Measure before you design.** If your social product's **median follower count is 40**, **push is fine**.

**Measure the 99th-percentile degree** (follower count). **That number**, not an architecture blog, **picks the design**.

**Notifications aren't timelines.** **Notifications** are a **second fan-out**, with **different latency needs**. Don't blindly reuse the home-timeline queue.

## What to take away

- Model feed generation explicitly as a trade-off between write amplification and read latency, instead of assuming one strategy suits the whole system.
- Identify your own "celebrity" outliers (any entity whose fan-out is orders of magnitude above the median) early, and special-case them before they degrade the common path or cause an incident.
- Precomputed caches, with a pull-based fallback for known outliers, are a durable pattern well beyond social feeds. They apply to any one-to-many broadcast problem.
- Measure your actual follower (fan-out) distribution before choosing an architecture. A strategy tuned for the median user can fail badly on the long tail.
