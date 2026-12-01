---
title: "Database Sharding Strategies That Survive Growth"
slug: "database-sharding-strategies"
description: "Hash-based, range-based, and directory-based shard keys compared, and why resharding is the expensive part nobody plans for early."
publishedAt: "2025-08-11"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Databases
  - Scalability
  - Distributed Systems
---

**Sharding** means splitting one database across several machines. You do it when a single machine runs out of disk, memory or write capacity, and a bigger machine is no longer enough. How the split works matters less than one decision: the **shard key**, the column that decides which machine each row lives on. Get that wrong and every later decision inherits the problem.

## Choosing a shard key

A good shard key does two things that pull against each other. It spreads data evenly across shards, and it keeps data that's queried together on the same shard.

- **Hash-based:** `shard = hash(user_id) % N`. Data spreads evenly, but range queries like "all orders this week" have to ask every shard, because consecutive ids land on effectively random shards.
- **Range-based:** split by ranges of the key, like users A to M on shard 1 and N to Z on shard 2, or by date. Range queries stay on one shard, but the load can be very uneven. A sudden signup surge, or a key that isn't spread out, piles everything onto one shard.
- **Directory-based:** a lookup table records which shard each key lives on. It's the most flexible, since you can move individual entries to rebalance, but every query now depends on that table, and it becomes a bottleneck unless it's heavily cached.

## The query that breaks first

You don't notice sharding until a query needs data from more than one shard. The database can't join across shards, so your application has to fetch from each one and stitch the results together. That's slower, and you lose the transaction safety a normal join gives you for free.

```python
# What used to be one SQL JOIN becomes application-level fan-out
def get_order_with_customer(order_id):
    order = shard_for(order_id).query("SELECT * FROM orders WHERE id = ?", order_id)
    customer = shard_for(order.customer_id).query(
        "SELECT * FROM customers WHERE id = ?", order.customer_id
    )
    return merge(order, customer)
```

So picking a shard key is really about how your data is used, not how it's modelled. Choose a key that keeps your most frequent queries on one shard, and accept that rare queries will have to visit several.

## Resharding is the expensive part

A bad choice doesn't fail on day one. It fails at the next capacity wall, when you need to go from N shards to more and move data around live, with no downtime, while writes keep coming in. Two ways to handle it:

1. **Create far more shards than you need from the start.** For example, use 4,096 logical shards spread over a handful of physical databases. Growing then means moving whole logical shards to new machines, not recalculating where every key goes.
2. **Write to both layouts during the move.** Send writes to the old and new layouts at once, copy over the history, check they match, then switch reads to the new one. It's more work to run, but it works when you didn't plan ahead.

## A rule of thumb

Don't shard until a single primary truly can't keep up. Read replicas, better indexes and caching solve most scaling problems more cheaply. Sharding gives you room to grow, but every operation that crosses shards gets harder. When you do shard, spend your design time on the key, not the mechanism. The mechanism is a solved problem; the key depends entirely on your queries.

## A worked example

Users are hashed by `user_id` into 16 logical shards on 4 physical databases. A directory table, or a consistent hash, maps each id to its shard. No request ever joins across shards: "show this user's orders" runs entirely on that user's shard. To grow, you split logical shards by moving a few at a time, writing to both places and then cutting over.

The awkward case is a hot key, like a celebrity whose account gets enormous traffic. You might give it its own shard, or put a cache in front.

## Common mistakes

- Sharding on a column with only a few values, so most rows land on the same shard.
- Sharding by `created_at`, so today's shard takes every write and melts.
- Treating cross-shard transactions as if they were local.
- Using auto-increment ids without a central id generator, so ids clash.
- Changing the hash function without migrating the data.
- Searches on other columns that have to ask every shard, every time.
- Needing globally unique values, like usernames, with no coordinator to enforce them.
- ORMs quietly making a round trip to every shard.
- Joining across shards in the app with huge `IN (...)` lists.
- Leaving resharding for "later", with no plan.

## When it's the wrong tool

Try a bigger machine and partitioning inside one database first. Read replicas may fix read load without any sharding. A 50 GB database doesn't need sharding. If your queries scan everything, a data warehouse or search index fits better. One tenant per shard only makes sense for large tenants; small ones should share. And don't shard because it's what big tech companies do. Stay unsharded until a real metric says you must.
