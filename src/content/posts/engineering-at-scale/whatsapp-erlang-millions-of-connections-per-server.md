---
title: "How WhatsApp Served Millions of Connections per Server With a Tiny Team"
slug: "whatsapp-erlang-millions-of-connections-per-server"
description: "How Erlang's lightweight process model and deep FreeBSD tuning let WhatsApp run hundreds of millions of users' traffic with a remarkably small team."
publishedAt: "2026-02-11"
updatedAt: "2026-09-16"
category: "WhatsApp"
tags:
  - Engineering at Scale
  - WhatsApp
  - Erlang
  - Concurrency
---

By the time **Facebook acquired WhatsApp in 2014**, it was serving **several hundred million users** with a strikingly **small engineering team**, often cited as only **in the dozens**.

That's an **outlier** in an industry where headcount usually scales roughly with user count.

**It wasn't an accident.** It came from deliberate **technology and product choices** that reduced how much engineering effort the system **demanded in the first place**.

## Erlang and lightweight processes

WhatsApp's backend was built mainly on **Erlang**: a language and runtime originally developed at **Ericsson** for **telecom switching**, where **massive concurrency** and **fault tolerance** were requirements from day one.

**Lightweight processes.** Erlang's **process model** is central to why it fitted so well.

- Erlang processes are **extremely lightweight**: **kilobytes**, not the **megabytes** typical of OS threads.
- So **one machine** could hold **millions** of concurrent, **mostly idle** connections **economically**.
- Each user's persistent connection maps naturally onto **its own isolated process**.

**Thread-per-connection** models common in other languages at the time **couldn't reach that density** on comparable hardware.

**"Let it crash".** Erlang's **OTP** framework adds a fault-tolerance philosophy often summed up as "**let it crash**".

- You **don't** try to defensively handle every possible error inline.
- Processes are organized into **supervision trees**.
- A **failed process** is simply **restarted by its supervisor**, isolated from the rest of the system.

**Hot code upgrades.** Erlang also supports **hot code upgrades**: deploying new code **without dropping existing connections**.

Together, these gave WhatsApp **resilience** and **operational simplicity** that would have been much harder to build from scratch on a more conventional stack.

## Pushing a single server further with FreeBSD tuning

**Erlang alone wasn't enough.**

WhatsApp engineers (notably **Rick Reed**) have written and spoken about extensive **low-level FreeBSD kernel tuning**, to push individual servers to **millions** of concurrent connections:

- **network stack** parameters,
- **file descriptor** limits,
- **interrupt handling**,

all tuned well past typical out-of-the-box defaults.

This is **unglamorous, deep systems work** that rarely gets attention, but it **directly determined** how many servers WhatsApp needed for its **entire global user base**.

## Simplicity as a deliberate scaling strategy

**WhatsApp's product philosophy reinforced the technical one.**

For years, the company avoided a large feature surface: **no ads**, and a **famously minimal** feature set. So there was simply **less system** to build, operate and keep reliable.

Combined with Erlang's **built-in distribution and supervision**, that let WhatsApp run at massive scale **without** a large operations or SRE organization.

Co-founders **Jan Koum** and **Brian Acton** were known for this **ethos of restraint**. It became a widely cited **counterexample** to the assumption that hundreds of millions of users need either a **large headcount**, or constantly **chasing distributed-systems fashion**.

## How copying massive connection density goes wrong

WhatsApp's Erlang servers became famous for holding **millions of TCP connections per box**.

**Copying the headline.** Copying **the headline** while ignoring that the **process model**, the **OS limits** and the **protocol** (mostly idle connections, tiny messages) **all had to fit together**.

A mid-size version:

- **measure bytes per idle connection**,
- set `ulimit` / `somaxconn` **honestly**,
- **don't assume** Go or Node will match Erlang's scheduling **without work**.

**Reconnect storms.** **Reconnect storms.** A point of presence dies, **millions of phones retry at once**, and the remaining boxes **accept until memory runs out**.

**Accept backpressure** and **randomized backoff** are **part of the product**.

**One hot mailbox.** **One hot mailbox** (a **celebrity broadcast**) is still **one VM process** if you modelled it badly. **Erlang doesn't magically shard your domain.**

**Hidden limiters.** **NICs**, **file descriptors** and **TLS handshakes** become the limit **before CPU** does.

**Short load tests.** **Kernel tuning without a load test** that holds **idle connections for hours** will **lie**. **Memory leaks** and **timer wheels** show up **late**.

**Per-connection observability.** **Per-connection observability is impossible** at that density. **Sample.**

**Right-size it.** With **50,000 connections**, a **boring HAProxy plus app servers** is enough.

**Borrow:** the discipline of a **small team that knew its runtime deeply**. Not a million-connection goal.

**The anti-pattern.** A chat prototype that opens a **WebSocket per browser tab**, with **no heartbeat timeout**, then **blames the language**.

## What to take away

- Pick a runtime whose concurrency model matches your workload's shape. Many long-lived, mostly idle connections is a specific pattern that thread-per-connection stacks handle poorly, whatever the hardware.
- Feature minimalism is itself a scaling strategy. Every feature you don't build is a system you don't have to run, debug and keep online.
- Invest in low-level OS and kernel tuning before assuming the answer to a capacity problem is simply more machines.
- Fault-isolation patterns like supervision trees ("isolate and restart", instead of "handle every error inline") reduce how much defensive code you have to write and maintain.
