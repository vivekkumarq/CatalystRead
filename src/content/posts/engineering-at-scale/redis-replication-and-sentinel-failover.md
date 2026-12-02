---
title: "Redis Replication and Sentinel: Failover That Is Fast, and Split Brain That Is Forever"
slug: "redis-replication-and-sentinel-failover"
description: "How Redis async replication and Sentinel (or Cluster) elect a new primary, and why a missed replica can still accept writes you will never see again."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Redis"
tags:
  - Engineering at Scale
  - Redis
  - Reliability
  - Distributed Systems
sources:
  - title: "Redis Sentinel"
    publisher: "Redis"
    url: "https://redis.io/docs/latest/operate/oss_and_stack/management/sentinel/"
  - title: "Replication"
    publisher: "Redis"
    url: "https://redis.io/docs/latest/operate/oss_and_stack/management/replication/"
---

**Redis replication is asynchronous by default.**

The **primary** ships a stream of commands (or a backlog of deltas) to its **replicas**.

That's why a **failover can lose the last handful of writes**. And it's why **Sentinel** exists: a **distributed set of watchers** that **vote** a replica up to primary when the primary is gone.

**Redis Cluster** is a different packaging: hash **slots**, plus its **own** failover.

Many teams still run Sentinel in front of a classic primary-plus-two-replicas trio, because that's what they set up in 2016.

The engineering lesson is the same either way: **failover is a consensus problem**, bolted onto a data-structure server that **isn't Raft for your keys**.

## Asynchronous means a window of loss

**Replicas can lag by seconds.** A replica can be **seconds behind**, if the network, or the replica's event loop, is busy.

**`WAIT`** and acknowledgements exist if you want to **pay latency** for **durability** across N replicas.

- Most **cache** users don't.
- Most **session-store** users **should have thought about it**.

**Clients must find the new primary.** After a failover, clients must **discover the new primary**.

- **Sentinel** publishes it.
- **Cluster** nodes **gossip** it.

Client libraries that **cache a TCP connection** to the **old** primary will write into a node that's now a **replica**, or still a **zombie primary**.

Replica-protection settings (`replica-read-only`, Cluster **epochs**) try to stop the zombie. They **aren't automatic** in every historical setup.

**Full versus partial resync.** **Full resync** versus **partial resync** (`PSYNC`, using the backlog) is the difference between **brief replica lag**, and a **multi-minute cache-miss storm**, when the backlog was too small.

## Sentinel's quorum isn't a data quorum

Sentinel needs a **quorum of Sentinels** to:

1. **agree** the primary is down,
2. **pick** a replica, by priority and replication offset.

**Sentinel placement.** **If all the Sentinels are in one availability zone**, you'll either:

- **fail over** for a brief blip, or
- **fail to fail over** during a real outage.

**Split brain.** **Split brain**: **two primaries** accepting writes, each replicating to different clients.

**Redis data doesn't merge.** You **choose a survivor**, and **delete** the other history.

That's why **fencing the old primary** is part of the runbook, not an afterthought:

- STONITH,
- **updating configs**,
- `CLIENT PAUSE`,
- **killing the process**.

**Cluster mode's trade-off.** **Cluster mode** reduces some operational load, and adds **hash-slot migration** pain.

It still has **epochs** and **failover elections**. It **doesn't** make Redis a CP database for arbitrary **multi-key transactions across slots**.

## How Redis high availability goes wrong

**A zombie primary.**

1. A primary **pauses** long enough for Sentinel to **fail over**.
2. Then it **resumes**, and accepts writes from a client that **didn't reconnect**.

The fix:

- `min-replicas-to-write`,
- client libraries **tested** against Cluster or Sentinel,
- a **network policy** that stops the **old primary** receiving app traffic after demotion.

**The wrong replica wins.** **Replica priority** set to 0 on the **only node with enough RAM**, so failover picks a **tiny box**, which promptly runs out of memory.

**Busy mistaken for dead.** **Monitoring pings Redis** while its event loop is **blocked on a huge command**.

- Sentinel thinks it's **down**, and **fails over**.
- The "down" node was just **busy**.

**Tune `down-after-milliseconds`** against your **worst legitimate** command, or **ban** those commands.

**Capacity planning.** **Diskless sync**, and **replica backlog sizing**, belong in **capacity planning**.

**Name what Redis is for.**

- **If Redis is a cache**, maybe you should **fail over faster**, and accept an **empty** cache: rebuild from the source.
- **If Redis is a lock, or a stream**, you **can't**.

**Name which one you are.**

**Test failover on a schedule**, **including the client side**.

A Sentinel that works in staging with **three apps** isn't a Sentinel that works with **200 microservices** and **DNS TTLs**.

**Document the data-loss window** in your service-level objective.

## What to take away

- Treat asynchronous replication lag as your data-loss budget. Use `WAIT`, or a different store, if that budget is zero.
- Fence old primaries. Don't rely on clients to notice.
- Place Sentinels (or Cluster nodes) across failure domains, with a real quorum.
- Rehearse failover including client reconnection, not just `INFO replication`.
