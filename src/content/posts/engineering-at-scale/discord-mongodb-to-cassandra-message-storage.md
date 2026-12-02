---
title: "Discord's First Big Migration: MongoDB to Cassandra for Messages"
slug: "discord-mongodb-to-cassandra-message-storage"
description: "Why Discord outgrew a single MongoDB replica set for message storage and moved to Cassandra years before its later ScyllaDB migration."
publishedAt: "2025-06-28"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Databases
  - Migrations
---

In Discord's earliest days, messages were stored in **MongoDB**.

That made complete sense for a young product. MongoDB's document model was flexible and fast to build against, and a single replica set was easy to run when message volume was modest.

That equation flipped hard as Discord grew.

- By **a few hundred million** stored messages, the single replica set was straining.
- As Discord approached **a billion** messages, the writing was on the wall.

Staying on MongoDB meant either a painful multi-shard deployment, or accepting the performance ceiling of the existing setup. Neither fitted where the product needed to go.

So Discord moved message storage to **Cassandra**. That was years before the later, widely discussed move off Cassandra to ScyllaDB, which solved a different set of problems at a later stage.

## Why Cassandra fitted the message workload

Discord's message data has a shape that maps unusually well onto Cassandra:

- Messages **belong to channels**.
- They're almost always read **by channel and time range** (scrolling through a channel's recent history).
- They're overwhelmingly **append-only**. Edits and deletes are rare compared with the write volume.

Cassandra's **wide-column** model let Discord:

- use the **channel** as the partition key,
- **cluster** rows within it by **message ID**, which is roughly sortable by time (similar in spirit to Twitter's Snowflake IDs).

So "get the most recent messages in this channel" became an efficient **range query against one partition**, not a scatter-gather across shards.

Just as important, Cassandra scales **horizontally and linearly**, with no single leader node coordinating writes.

In a MongoDB replica set, writes to a given shard all go through a primary. Discord needed to keep adding capacity simply by adding nodes, without hitting the ceiling of one primary's write throughput.

```
channel_id (partition key) --> messages clustered by message_id (time-sortable)
```

## Migrating a live, growing dataset without downtime

Moving a growing, latency-sensitive dataset the size of Discord's message history to a completely different database and data model isn't a weekend project.

The migration had to:

- run **both systems in parallel** for a while,
- **backfill** historical data into Cassandra while new messages kept flowing in,
- **cut reads over carefully**, so a bug in the migration path couldn't show up as missing or duplicated messages in someone's channel history.

Discord's engineers wrote about it candidly, including the operational lessons of running two large stateful systems side by side.

## Setting up the next decade of storage decisions

This migration set the **data model**: partition by channel, cluster by a time-sortable ID.

Discord kept that model even through the later move off Cassandra itself, when compaction pain and tail latency at much higher scale pushed them to ScyllaDB.

The lesson outlived the database it was built for: **get the partitioning and access-pattern design right**, and you can swap the storage engine later, without redesigning how the application thinks about its data.

## What broke as they scaled

**A MongoDB primary is a write funnel.** As Discord approached hundreds of millions, then a billion messages, that funnel (plus a working set that no longer fitted in RAM) made "just add a secondary" useless.

Sharded Mongo was a possible path. Discord chose Cassandra instead, because the access pattern was already clear: almost every read is "messages in this channel, newest first", and writes are appends.

That maps to `channel_id` partitions, clustered by a time-sortable, Snowflake-like ID. A document store that encourages fetching rich objects was the wrong shape for an ever-growing log.

**The migration mechanics were demanding.** Two systems, one growing firehose:

- The backfill must be idempotent.
- Message IDs must never collide.
- Edits and deletes during the dual-write window must apply to both systems.

A user scrolling through history is an integration test you can't fake. Discord's write-ups treat this as months of operational work, not a dump and restore.

**The model outlived Cassandra.** When GC and compaction later justified ScyllaDB, they didn't go back to Mongo's document layout. Partitioning by channel stayed the invariant.

That's the scaling lesson: **choose the key for the query you can't afford to make slow**.

## The same idea for a smaller team

- Store chat as an **append-only log**, keyed by room and ordered by ID.
- Postgres with a `(channel_id, message_id)` key and an index for recent messages will take you a long way.
- Move to a wide-column store when one primary can't absorb the writes, or history no longer fits a comfortable working set.
- Don't shard prematurely.

When you do migrate:

1. Dual-write new messages first.
2. Backfill the old ones.
3. Compare reads on a shadow path before switching.

## What to take away

- Match your data model to your dominant access pattern early. Discord's channel-partitioned, time-ordered design paid off across more than one storage engine, because it reflected how the data was actually read.
- A single-primary replica set has a real ceiling on write throughput. If your growth will exceed it, plan the migration before you're forced into it under pressure.
- Running the old and new storage systems in parallel, with careful backfill and cutover, beats a risky big-bang switch for data users rely on being complete and correct.
- A good data model can outlive the database it was designed for. Invest in getting the model right, whichever product it runs on today.
