---
title: "Vitess VTGate: How Queries Find a Shard Without the App Becoming a Router"
slug: "vitess-vtgate-routing-model"
description: "VTGate, VSchema, and scatter vs targeted queries: the routing layer that made YouTube's MySQL split look like one database."
publishedAt: "2026-08-18"
category: "Databases"
tags:
  - Databases
  - Vitess
  - MySQL
  - Sharding
sources:
  - title: "VTGate"
    publisher: "Vitess documentation"
    url: "https://vitess.io/docs/reference/programs/vtgate/"
  - title: "VSchema"
    publisher: "Vitess documentation"
    url: "https://vitess.io/docs/reference/features/vschema/"
---

**Vitess** sits in front of many MySQL servers and presents them to your app as (mostly) one MySQL. Two pieces do the work:

- **VTGate** is a stateless proxy. It reads your SQL, checks the **VSchema** (Vitess's map of how data is split), and sends the work to the right place.
- **VTTablet** runs alongside each MySQL server and handles the requests VTGate sends it.

The promise is that your app never needs to know which shard holds `user_id = 42`. The catch is that VTGate can only hide the sharding when your SQL gives it enough information to route the query.

## The VSchema is the contract

In the VSchema you declare keyspaces (logical databases), which tables are sharded, and the **sharding key** columns. VTGate finds the right shard by hashing or looking up that key from an equality condition like `WHERE tenant_id = ?`.

If the condition is missing, the query goes to **every** shard (scatter), or is rejected, depending on settings. `SELECT * FROM users` on a sharded table is an event for the whole fleet. `SELECT * FROM users WHERE id = ?`, with `id` as the shard key (a **vindex**), touches just one shard.

```sql
-- targeted: vindex on customer_id
SELECT * FROM orders WHERE customer_id = 42;

-- scatter: no routing information
SELECT * FROM orders WHERE status = 'OPEN';
```

There are two kinds of vindex:

- **Unique vindexes** guarantee global uniqueness, using a lookup table or a fixed hash.
- **Non-unique vindexes** map many rows to one shard.

Joins across shards are limited. Vitess can do some scatter-and-merge, but the happy path is joining only within one shard, or copying data so you don't need the join. An OLTP query like `JOIN orders JOIN inventory` with no shared key will push you towards an unsharded keyspace for reference data, or a different data model.

## Transactions and sessions

A VTGate session is pinned to whichever shards your transaction touches. A transaction across two shards becomes two-phase commit (if you've enabled it) or isn't allowed, so keep transactions to one shard.

Things like `LAST_INSERT_ID()`, connection state and some MySQL session variables are emulated. ORM "smart" features that query `information_schema` on every request will surprise you.

**Resharding** is a built-in Vitess feature: it splits or merges shards while still serving traffic, using VReplication. Your app doesn't change its hash function mid-flight; hiding that is the whole point of the routing layer. You still plan resharding windows and watch replication lag.

## What goes wrong

- **VTGate is in the data path.** Run several, watch the CPU spent parsing and planning, and cache query plans.
- **A wrong VSchema** deploys as a wrong routing table.
- **Scatter storms** show up as every MySQL server spiking at once.
- **Pinning bugs** show up as uneven CPU across shards.

If you only have one primary MySQL, you don't need Vitess. But if you're about to hash `user_id` by hand in every service, VTGate is cheaper than building N home-made routers. PlanetScale's product is this architecture as a service; the routing model is still the VSchema.

Read the VSchema reference until you can label each of your top queries as targeted, scatter or not allowed. Then put `vtexplain` in CI for that set of queries. The proxy can't invent a shard key you didn't put in the `WHERE` clause.
