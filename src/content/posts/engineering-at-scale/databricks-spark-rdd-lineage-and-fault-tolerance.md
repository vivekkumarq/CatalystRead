---
title: "Lineage, Not Checkpoints: How Spark RDDs Recovered from Lost Nodes"
slug: "databricks-spark-rdd-lineage-and-fault-tolerance"
description: "Zaharia et al.'s NSDI 2012 RDD paper showed that coarse-grained lineage can rebuild lost partitions without replicating every intermediate byte."
publishedAt: "2026-10-05"
updatedAt: "2026-10-05"
category: "Databricks"
tags:
  - Engineering at Scale
  - Databricks
  - Apache Spark
  - Distributed Systems
sources:
  - title: "Resilient Distributed Datasets: A Fault-Tolerant Abstraction for In-Memory Cluster Computing"
    author: "Zaharia et al."
    publisher: "NSDI 2012"
    url: "https://www.usenix.org/conference/nsdi12/technical-sessions/presentation/zaharia"
  - title: "Spark: Cluster Computing with Working Sets"
    author: "Zaharia et al."
    publisher: "HotCloud 2010"
    url: "https://www.usenix.org/conference/hotcloud-2010/spark-cluster-computing-working-sets"
---

**Hadoop MapReduce** made cluster computing reliable by writing every shuffle to disk.

That was a fine way to survive a node dying, and a poor way to iterate on a machine-learning working set that needed to stay in memory.

Matei Zaharia and colleagues at UC Berkeley's AMPLab (later Databricks' founding team) proposed **Resilient Distributed Datasets (RDDs)**:

- **immutable**, partitioned collections of data,
- with **coarse-grained lineage**.

You describe **transformations** (map, filter, join) as a graph. If a partition is lost, Spark **replays the graph** for that partition, instead of keeping a replica of every intermediate buffer.

The paper is from NSDI 2012. **Spark** is the system that made the idea the default for a decade of lakehouse compute.

## Why coarse-grained lineage beats fine-grained replication

**Fine-grained** systems (some in-memory data grids, some actor stores) log or replicate every individual update. That's the right model for mutable shared state.

But data-parallel analytics is mostly **bulk transforms**: the same function applied to every record.

Recording "this partition is `map(f)` of that partition" is **tiny** compared with the data itself. Rebuilding costs CPU, plus re-reading the parent (often from HDFS, or later, object storage).

The paper's bet: failures are rare enough, and compute cheap enough, that occasionally replaying work beats always writing replicas of cached data.

**Immutability carries the weight.** If partitions could change in place, the lineage would lie. So Spark's programming model pushes you towards transformations that produce **new** RDDs.

**Persistence** (`cache`, or `persist` with a storage level) is a **performance hint**: keep this dataset in memory, or on local disk. The source of truth for recovery is still the lineage plus the original input files.

Unless you **checkpoint**. A checkpoint cuts the graph and writes a snapshot, for when lineage would be too long: deep iterative algorithms, or unstable shuffle files.

## Narrow versus wide dependencies, and the shuffle tax

The RDD paper's other lasting vocabulary is the **shape of a dependency**.

- **Narrow** dependencies (map, filter): a failed child partition can be rebuilt from **one** parent partition.
- **Wide** dependencies (groupByKey, some joins): need a **shuffle**, because many parents contribute to one child.

Losing a shuffled partition is expensive, because you may need to rerun a large stage.

Spark's DAG scheduler retries tasks, then stages, and in nasty cases recomputes further upstream.

That's why a "small" **data skew** (one key hashing to one reducer) is both a performance bug *and* a reliability bug. That one task is the one that gets retried forever.

**Lineage isn't free for the scheduler either.** Extremely long chains, with no checkpoints, create large DAG metadata, and painful recovery after a failure near the end of a pipeline.

Spark later added more checkpointing and write-ahead mechanisms for streaming. The batch lesson remains: **if you can't afford to recompute from the source, materialize.**

Databricks' company history starts here, even though its products today are Delta, Photon and Unity Catalog.

The RDD abstraction taught a generation that **fault tolerance can be a property of the plan**, not of a replicated heap. When you debug a Spark job today, you're still staring at stages that exist because of that paper.

## What to take away

- For bulk transforms, record how data was derived, instead of replicating every intermediate dataset.
- Prefer immutable partitions. Mutation makes lineage a lie.
- Treat shuffles as failure domains. Skew and lost reduce partitions dominate both tail latency and retries.
- Checkpoint when lineage depth, or iterative loops, make a full replay longer than writing a snapshot.
- Cache is a hint. Recovery still needs the original inputs, or an explicit checkpoint.
