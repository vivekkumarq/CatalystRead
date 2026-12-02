---
title: "Hotel Availability at Booking.com: Search That Must Not Sell a Room Twice"
slug: "booking-availability-search-hotel-inventory"
description: "How Booking.com's availability search combines cached hotel inventory, partner feeds, and last-minute checks so a search result still has a room at checkout."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Booking.com"
tags:
  - Engineering at Scale
  - Booking.com
  - Search
  - Distributed Systems
sources:
  - title: "Booking.com Engineering"
    publisher: "Booking.com"
    url: "https://medium.com/booking-com-engineering"
  - title: "Connectivity and availability"
    publisher: "Booking.com"
    url: "https://partner.booking.com"
---

Hotel search looks like web search, until you notice that each result is a **room-night that can disappear while the user is still reading the page**.

Booking.com draws on a mix of sources: hotels it represents directly, channel managers, and connections to other online travel agencies. So availability is a **distributed, delayed, and sometimes wrong** dataset.

The engineering job is to make search:

- **fast** enough for type-ahead across the whole world,
- **accurate** enough that checkout doesn't bounce,
- **honest** enough that partners don't get overbooked into a support crisis.

## An index of what's possible, and the truth at booking time

A common pattern in travel has two paths:

1. **A fast path** that filters hotels *likely* to have a room, using a cached availability index, cached rates, and geographic and filter conditions.
2. **A slower confirmation**, at the property page or checkout, against a more live source.

- If you call the partner for every keystroke in search, the partner falls over, and you get rate-limited.
- If you never call the partner, you sell ghost rooms.

Systems at Booking's scale keep a **derived index**, with cache lifetimes that depend on how volatile each property is. A 2,000-room resort on a Tuesday isn't the same as a 3-room B&B on New Year's Eve.

**Rates and restrictions are part of availability** too: a minimum stay, "closed to arrival" on certain dates. A room that exists but can't be booked for that particular stay is a miss, not a hit.

Search that ignores restrictions is a pretty grid of dead ends.

## Fan-out, geography, and the long tail of properties

Queries combine location, dates, number of guests and filters. The index is **sharded** by geography or property ID.

A query for all of "Europe" that fans out to too many shards creates a long latency tail. Going from coarse to fine geography, and pre-aggregating, both help.

Personalization and ranking sit on top. They must never promote sold-out properties just because the ranker is fresher than the availability data.

**Overbooking policy is a business rule encoded in software.** Some partners allow it, some don't. The platform has to know which promise it made to the traveller.

When two users click on the last room at once:

- **Idempotent booking requests** help.
- **Holds** (temporary allocations) reduce double sales.

Holds expire, and races around expiry are where incidents come from.

## How inventory search goes wrong

**A cache stampede during a flash sale.** Every node misses its cache at once, every node calls the channel manager, the manager times out, and search shows either nothing or everything.

The fix:

- serve slightly stale results while refreshing in the background (**stale-while-revalidate**),
- reserve a fixed amount of concurrency for each partner,
- show "available" from a slightly stale cache, but do a hard check before taking payment.

**Date boundaries and timezones.** A room "available tonight" depends on whose clock you mean: the user's, the server's, or the hotel's local midnight.

**Occupancy.** A search for 3 adults shouldn't show a room that sleeps 2. But extra-bed rules differ by partner. Wrong occupancy filters create checkout failures that look like payment bugs.

**Partner connectivity outages.** When a partner can't be reached, downgrade the property to "check rates", not a confident "yes".

Some habits that help:

- Measure **look-to-book** and **cancellations after booking** as quality metrics, not just search latency.
- Don't rebuild the availability index from a nightly dump. You'll be wrong all afternoon. Incremental updates and partner push matter.
- Test a double-click on the last room, from two data centres at once. That *is* the product.

## What to take away

- Separate fast cached search from a live confirmation check before money moves.
- Protect partner APIs with concurrency limits. Your search traffic isn't their capacity plan.
- Put restrictions and occupancy in the index, not just "rooms > 0".
- Use short holds that expire for last-room races, and test them across regions.
