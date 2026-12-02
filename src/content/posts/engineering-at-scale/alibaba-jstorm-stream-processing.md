---
title: "JStorm: Alibaba's Storm Fork When the In-House Stream Had to Outrun the Upstream"
slug: "alibaba-jstorm-stream-processing"
description: "How Alibaba forked Apache Storm into JStorm to get a faster, more operable stream processor for commerce and logging pipelines at internal scale."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Alibaba"
tags:
  - Engineering at Scale
  - Alibaba
  - Stream Processing
  - Data Engineering
sources:
  - title: "JStorm"
    publisher: "Alibaba"
    url: "https://github.com/alibaba/jstorm"
  - title: "Apache Storm"
    publisher: "Apache Software Foundation"
    url: "https://storm.apache.org"
---

**Apache Storm** made a particular model of stream processing popular: a graph (DAG) of **spouts** (sources) and **bolts** (processing steps). Tuples (records) flow through, workers crash, and the cluster tries to **ack** (confirm) every tuple.

Alibaba's traffic and operational needs produced **JStorm**: an internal, later open-source, fork of Storm. It aimed for:

- higher throughput,
- a more Java-native runtime,
- operations that worked at a size where a Storm cluster had been outgrown.

Forking a stream processor is a serious choice. You'll own compatibility. You'll lag behind or run ahead of upstream. And you're betting that the programming model is right, and only the implementation is the bottleneck.

## Why fork instead of waiting

Storm's early JVM model, its use of ZooKeeper and its worker isolation had sharp edges at very high tuple rates.

Alibaba's writing about JStorm emphasized:

- performance work,
- a different networking (Netty) and serialization path,
- features that made deployment easier in their environment.

The topology API stayed deliberately familiar. Migrating a thousand bolts costs more than swapping the engine under the same DAG model.

At Alibaba, stream jobs aren't just for recommendations. They handle logging, metrics, risk and commerce events.

**Backpressure and ack storms** (when acknowledging each tuple costs more than the actual work) become the incident. A fork that can turn acks off for paths that tolerate loss, or batch them, gains throughput.

## Exactly-once is a negotiation

Storm's original guarantee was **at-least-once delivery**, plus bolts written to be idempotent. That's still the honest story for many pipelines.

Transactional topologies, and later frameworks like Flink, chased stronger guarantees. JStorm lived in an era when Alibaba was investing in other engines too.

The lesson isn't "JStorm won streaming". It's that a company of Alibaba's size will run **several** stream processors, and will fork when an open-source core is almost right.

**State inside bolts is a trap.** In-memory state dies with the worker. External stores end up being the real processor. Design for that, or you'll rediscover why Flink's managed state was so appealing.

## How Storm-style clusters go wrong

**The coordinator becomes a hotspot.** If ZooKeeper or Nimbus (the master) is overloaded, the cluster can't rebalance, while tuples pile up in Kafka (or TimeTunnel, in Alibaba's world). The fix: keep coordinators boring, and make the **log** the buffer of record, so a processing outage doesn't lose the incoming stream.

**Topologies share a cluster without isolation.** One bolt that fails to deserialize something runs out of memory, and takes down workers running unrelated jobs. Cgroups and per-topology clusters exist for a reason.

**Schemas change without a contract.** Downstream bolts hit null-pointer exceptions, and replay forever. Version your payloads.

**Slow calls inside the ack chain.** A slow HTTP call in the chain stalls the spout. Do I/O in a way that doesn't block the worker's event loop.

If you fork, **staff it**. An abandoned fork is worse than upstream Storm with known bugs.

Today, prefer contributing upstream, or using Flink or Spark Structured Streaming, unless you already run JStorm.

The piece worth borrowing is the **operational metrics**: tuple failure rate, end-to-end latency and spout lag, on dashboards that alert people.

Replaying from the log after a bad deploy should be a button with a start offset, not a rebuild from last week's Hive dump. If you can't name the offset you'd rewind to, you don't really operate a stream yet.

## What to take away

- Keep the DAG programming model stable, even when you replace the engine underneath.
- Buffer in a durable log. The processor should be allowed to die.
- Isolate topologies, so one bad bolt can't crash the whole company.
- Measure acks, failures and lag. "The Storm UI is green" isn't a pipeline service level.
