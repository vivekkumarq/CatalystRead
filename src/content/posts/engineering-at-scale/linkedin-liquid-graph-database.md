---
title: "LIquid: The Graph Database Behind 'How You're Connected'"
slug: "linkedin-liquid-graph-database"
description: "How LinkedIn built LIquid, an in-memory distributed graph engine, to answer connection-degree and shortest-path queries over its member network in real time."
publishedAt: "2026-01-20"
updatedAt: "2026-09-16"
category: "LinkedIn"
tags:
  - Engineering at Scale
  - LinkedIn
  - Graph Databases
  - Distributed Systems
sources:
  - title: "LinkedIn Engineering Blog"
    publisher: "LinkedIn"
    url: "https://engineering.linkedin.com"
---

LinkedIn's entire premise as a product rests on a **graph**: members, connections, companies, schools, and the edges between them.

Many features need to **traverse** that graph, often several hops deep, in the time it takes a page to load:

- showing whether someone is a **1st, 2nd or 3rd-degree** connection,
- finding a **path of introductions** to reach someone,
- powering **"People You May Know"**.

A relational database, even a well-indexed one, is a poor fit:

- A multi-hop connection query becomes a **chain of joins**, which gets prohibitively expensive as the number of hops grows.
- The graph (hundreds of millions of members and their relationships) is far too **large**, and **changes too often**, to treat as a batch artifact refreshed occasionally.

LinkedIn built an internal **distributed graph engine**, called **LIquid** internally, to serve these traversal queries **online**, with **fresh** data, at the latency a live product page needs.

## The graph lives in memory, sharded across a cluster

LIquid's core decision was to keep the graph **in memory**, instead of treating disk as the main access path.

Why? Graph traversal is dominated by **random access** to whichever node a hop happens to land on. That's exactly the access pattern that punishes disk-backed storage.

The graph is too big for one machine, so LIquid **partitioned members** across a cluster. Each node holds an **in-memory shard** of the graph, along with the adjacency information needed to answer traversals touching that shard.

**Queries fan out across shards.** A **multi-hop query** (computing connection degree, or finding a path between two members) usually has to **fan out across shards**, because a member's connections are rarely confined to one shard.

LIquid's query execution handled that internally:

- coordinating **partial traversals** across nodes,
- **merging** the results.

So the complexity of a distributed, multi-hop **breadth-first search** was hidden behind an interface that looked like **one logical graph** to the caller.

## Staying fresh while the graph changes

Unlike a graph computed periodically in Hadoop for offline analysis, LIquid had to reflect new connections, profile updates and other changes **close to real time**.

A member expects a brand-new connection to show up the very next time they check someone's degree.

So LIquid's ingestion path applies a **continuous stream of graph mutations** into the in-memory structure, **without a full rebuild**.

That's consistent with a broader LinkedIn pattern: use a **change stream** to keep a specialized serving store current, instead of periodically recomputing it wholesale.

```
member/connection updates --> mutation stream --> in-memory graph shards
                                                         |
                                          multi-hop query --> fan-out across shards --> merge --> result
```

## What a mid-size team can borrow

LIquid existed because degree and shortest-path queries over a professional graph can't be done with a generic relational join, if they must finish while a page loads.

**Most companies don't need a custom in-memory graph engine.** They *do* need an honest split between:

- the **system of record**,
- the structure that answers "are these two people close?"

A practical version:

- a **periodically rebuilt adjacency snapshot**, in Redis, RocksDB, or even a sharded SQL table of pairs,
- with a strict service level: if the snapshot is stale beyond N minutes, the product **degrades** to a plain "Connect" button, without path explanations, instead of blocking the request.

## How graph serving goes wrong

**Treating the graph engine as writable truth.** Product teams start writing mutations straight to the in-memory copy, because it's fast. Then a restart, or a rebalance, **loses an edge** that never landed in the system of record.

**Supernodes.** Recruiters, celebrities and company pages, with **millions of edges**, blow up breadth-first search, unless you cap expansion, sample, or precompute. Random-walk and degree features for recommendations have the same hotspot.

Borrow the **query budget** idea (hop limits, timeouts, and a fallback) before you borrow distributed shared memory.

**Privacy leaks.** Graph features can **leak privacy**, if hop-2 results include people who opted out of being found. **Authorization has to sit inside the traversal**, not as a filter applied after you've already fetched the path.

## What to take away

- When your access pattern is dominated by random, multi-hop traversal, an in-memory, graph-native structure usually beats forcing the same queries through relational joins, however well indexed.
- Sharding a graph forces you to design for cross-shard fan-out from day one. Don't assume queries will stay neatly inside one partition as the data grows.
- Keep specialized serving stores fresh with a continuous mutation stream, instead of periodic full rebuilds, especially when users notice staleness immediately (a new connection that doesn't show up yet).
- Hide distributed query complexity (fan-out, partial results, merging) behind one logical interface, so calling code doesn't need to know how the data is partitioned.
