---
title: "From Ruby to the JVM: Twitter's Finagle Bet"
slug: "twitter-ruby-to-jvm-finagle-rpc"
description: "Why the Fail Whale era pushed Twitter off a Ruby on Rails monolith toward JVM services and Finagle, its shared asynchronous RPC framework."
publishedAt: "2025-06-24"
updatedAt: "2026-09-16"
category: "Twitter"
tags:
  - Engineering at Scale
  - Twitter
  - JVM
  - Service Architecture
---

In its early years, Twitter ran entirely on a **Ruby on Rails monolith**.

As growth accelerated, it became infamous for a very visible failure: the **Fail Whale**, the error page users saw when the site **couldn't keep up with load**.

Some of that was **growing-pains architecture**, not anything specifically wrong with Ruby. But Twitter's engineers concluded that the combination of:

- **MRI Ruby's threading model**,
- the operational overhead of scaling **one monolithic Rails app** to Twitter's traffic,

wasn't going to get them where they needed to go.

The response was a **multi-year migration** to a **service-oriented architecture** on the **JVM**. The **tweet timeline**, the hottest path in the product, was among the first big pieces to move.

## Choosing the JVM for its runtime maturity

Twitter's engineers were explicit: the move **wasn't "Ruby is bad"**. It was "we need a runtime with **mature, battle-tested** support for the **concurrency and performance** our traffic requires."

The JVM offered:

- a **highly optimized JIT compiler**,
- **mature concurrency** primitives,
- a large ecosystem of **libraries and operational tooling**, making it practical to build **many independent services** instead of one big application.

**Scala, with Java alongside.** Twitter adopted **Scala** as the main language for new backend services. It valued Scala's mix of **JVM performance** and a more **expressive, functional-friendly** syntax than Java had at the time. Plenty of infrastructure was still written in **Java** itself.

**Search was an early win.** The **Search** team moved query serving off a **MySQL-backed Ruby stack** onto a **JVM system built with Lucene**.

That was one of the earliest visible wins. Its **latency and throughput** improvements made the case for migrating the rest of the company.

## Finagle: one RPC library instead of many

As Twitter split into more and more services, it hit the problem every company hits at that stage.

Every service-to-service call needs:

- **connection pooling**,
- **load balancing**,
- **retries**,
- **timeouts**,
- **failure handling**.

If each team builds that **independently**, you get **inconsistent, buggy networking code** duplicated across the company.

**Twitter built Finagle** to solve it **once**: a **shared, asynchronous RPC library**.

- It's built on **Netty**'s asynchronous networking layer.
- It uses Scala's `Future` abstraction to represent asynchronous operations that **compose cleanly**, instead of forcing engineers into **callback-heavy** code.

**Resilience by default.** Finagle made the operational patterns that matter at scale **defaults**, not opt-ins:

- **client-side load balancing** across service instances,
- **automatic retries with backoff**,
- **failure accrual** (circuit-breaker style), which **stops sending traffic** to a struggling instance,
- **consistent distributed tracing** across service boundaries.

Because every Finagle service got these behaviours **uniformly**, an engineer calling an unfamiliar service could reason about its **failure behaviour** without reading its code. **The framework's defaults told the story.**

```
client --Future[Response]--> Finagle (load balancing, retries, tracing) --> service instances
```

## A migration measured in years, not sprints

Leaving the Rails monolith **wasn't a rewrite done in one push**.

- It played out over **several years**, **service by service**.
- The monolith and new JVM services **coexisted and talked to each other** throughout.

That let Twitter **validate** the new stack's reliability and performance on individual high-value paths (like **search** and the **timeline**) **before** betting the whole product on it, instead of a big-bang cutover with no fallback.

## How a language and RPC migration goes wrong

Twitter moved hot paths from a Ruby monolith to **JVM services speaking Finagle RPC**, because the VM and the RPC library gave them **timeouts, connection pooling and load balancing as defaults**.

A mid-size version: **one RPC client** with **deadlines** and **metrics**, even if you stay on **one language**.

**Don't rewrite in Scala just to get a timeout.**

**A strangler that never strangles.** The Ruby app becomes a **slow router** to JVM services, **adding a hop** and a **failure mode**.

**Retrying non-idempotent calls.** **Finagle-style retries** on **non-idempotent POSTs**.

**Thread pools.** **JVM services fail by queueing.** Ruby failed by **being slow**. You'll need **bounded queues**, and **rejection**.

**No trace across languages.** **Debugging across languages without trace propagation** is a maze. Put a **trace ID** on the first Ruby request, and **carry it through**.

**Too many languages.** The **hiring and local-development cost** of a mixed estate is real. **Freeze the number of languages.**

**Use the modern equivalent.** Twitter's Finagle is now a **historical teacher** for **gRPC plus a resilience layer**. Use the teacher.

**Profile first.** If the monolith's problem is **N+1 queries**, the JVM will happily do **N+1 queries faster**. **Profile first.**

The lesson worth borrowing: **RPC as a library with opinions**, and a **measured extraction of a hotspot**. Not an identity change from Ruby to the JVM.

## What to take away

- A slow service is often more a resourcing and architecture problem than a language problem. But a runtime mismatch at your specific scale is a legitimate reason to change ecosystems.
- When you split into many services, build (or adopt) one shared RPC layer with sane defaults for retries, load balancing and tracing. Don't let every team reinvent networking resilience.
- Migrate the highest-value, highest-pain path first, to prove the new stack under real load before committing the rest of the company.
- An incremental, service-by-service migration where old and new systems coexist is usually safer than a big-bang rewrite, even if it takes longer.
