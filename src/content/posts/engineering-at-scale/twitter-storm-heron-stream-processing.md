---
title: "Storm to Heron: Rebuilding Twitter's Real-Time Stream Processor"
slug: "twitter-storm-heron-stream-processing"
description: "Why Twitter replaced Apache Storm with Heron, a re-architected stream processor with per-task process isolation and built-in backpressure."
publishedAt: "2025-09-22"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - Stream Processing
  - Real-Time Systems
sources:
  - title: "Twitter Heron: Stream Processing at Scale"
    author: "Sanjeev Kulkarni et al."
    publisher: "SIGMOD 2015"
  - title: "Twitter Engineering Blog"
    publisher: "Twitter"
    url: "https://blog.x.com/engineering"
---

Twitter's real-time infrastructure had to process **continuous streams** of events, with results available in **seconds**, not after a batch job:

- **tweets**,
- **engagement signals**,
- **ad metrics**.

**Apache Storm**, which Twitter acquired through **BackType** and open-sourced in **2011**, became the standard way to write these jobs.

They were expressed as **topologies** of:

- **spouts** (sources of data),
- **bolts** (processing steps).

But as Storm spread across more teams and topologies, its architecture showed **structural limits** that **no amount of tuning** could fully fix.

## Where Storm's model broke down

**Shared processes.** Storm packed **many independent tasks** into **shared worker JVM processes**. So a **resource-hungry or crashing** task could degrade or **take down unrelated tasks** in the same process.

**Painful debugging.** For the same reason, **debugging was painful**. Logs from many logically separate tasks **interleaved** inside one process, making it hard to isolate what **one misbehaving piece** was doing.

**No backpressure.** Storm had **no real backpressure**. If a downstream bolt **fell behind**, upstream queues could **overflow**. Topologies would **drop data** or **fail outright**, instead of degrading gracefully.

## Heron: same API, different internals

Twitter built **Heron** as a replacement.

- It kept **full compatibility** with Storm's **topology API**, so existing topologies could move over **largely unchanged**.
- It **re-architected almost everything underneath**.

**What changed:**

- **One process per task.** Each task runs as **its own operating-system process**, not sharing a JVM with unrelated tasks. That gives **real resource isolation**, and you can **profile or inspect one task** without noise from the rest.
- **A Topology Master** coordinates each running topology.
- **Stream Managers** handle data flow between containers, and implement **backpressure** directly. A **slow consumer naturally throttles its producers**, instead of letting queues grow unbounded.

This work was described in the **SIGMOD 2015** paper "**Twitter Heron: Stream Processing at Scale**".

## Running on shared infrastructure

Storm had **its own cluster manager**. Heron instead runs as **scheduled containers** on Twitter's existing **Mesos/Aurora** infrastructure: the **same shared scheduling layer** used for long-running services and batch jobs.

That meant:

- stream processing **shares hardware** with everything else, instead of needing **dedicated Storm clusters**,
- Heron **inherits Aurora's operational tooling** (health checks, rolling restarts, resource quotas), instead of reimplementing it inside the stream processor.

## The operational payoff

The biggest effect showed up in **incident response**.

- **Contained runaways.** A single **runaway task** could be **resource-capped or killed** without threatening the rest of its topology.
- **Clean profiling.** On-call engineers could **attach a profiler to one process** and get a **clean signal**, instead of parsing interleaved logs from dozens of tasks.
- **No more cascades.** **Backpressure** removed a whole category of **cascading failure**, where one slow bolt would eventually take an entire topology down.

Heron became Twitter's **standard real-time processing engine**, and was later released as **open source**.

## How stream processors go wrong

Storm, then Heron, processed the tweet stream with **at-least-once** (tuple-ack) semantics that **still surprise teams**.

**Duplicate side effects.** A **bolt that isn't idempotent**, plus a **lost ack**, gives you a **duplicate trending topic**, or a **double notification**.

A mid-size version: **Kafka Streams** or **Flink**, with a **written delivery contract**, and **side effects behind an idempotency store**.

**Adding parallelism to a database bottleneck.** **Backpressure** that looks like "**the topology is slow**", when a **downstream database** is the real limit. **Adding parallelism makes it worse.**

**One giant topology.** **Packing too much into one topology**, so deploying a **spam feature** risks the **timeline counters**. **Split them.**

**Losing the scheduler.** Heron/Storm-style clusters have a **master and workers**. **Losing the scheduler mid-deploy** is an incident class you must **rehearse**.

**Late data.** **Late data** after a partition stall **moves windows**. Decide: **processing time** or **event time**?

**Rewriting the engine yourself.** Twitter could **rewrite Storm into Heron** for efficiency. **You shouldn't.** If you're still on a homegrown Storm, **plan an exit** to a maintained engine.

**Topology-level metrics only.** **Metrics per bolt**, not just per topology, or you **won't find the slow stage**.

The lesson worth borrowing: treat streaming as an **operations product with backpressure**, not a graph you **drew once on a whiteboard**.

**Schema changes mid-topology.** **Schema changes in the middle of a topology** are a **quiet outage**.

A new field that **one bolt** serializes, and the **next** still treats as optional, will parse fine **until a null hits a counter**. **Version the tuple contract.**

**Spikes.** Capacity that's "fine" on a **quiet Tuesday** won't survive an **awards-show spike**.

Have a **shed path** that drops **low-value streams first**, so the paths that **page someone** still drain.

## What to take away

- Give logically independent units of work their own process or container, instead of packing many into one, even if it costs more overhead.
- Treat backpressure as a required part of any streaming system's design, not something to add after the first outage.
- When replacing core infrastructure, keep the existing API, so callers don't have to rewrite against the new system.
- Make debuggability (clean logs, isolated profiling) a stated design requirement, not an accidental property.
- Run specialized workloads (like stream processing) on the same shared scheduler as everything else, instead of standing up bespoke cluster management.
