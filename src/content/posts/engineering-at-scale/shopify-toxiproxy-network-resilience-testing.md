---
title: "Toxiproxy: Shopify's Tool for Breaking the Network on Purpose"
slug: "shopify-toxiproxy-network-resilience-testing"
description: "How Shopify built Toxiproxy to deliberately simulate latency, timeouts, and bandwidth limits so engineers could test resilience before production did."
publishedAt: "2026-02-25"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Reliability
  - Chaos Engineering
sources:
  - title: "Shopify Engineering Blog"
    publisher: "Shopify"
    url: "https://shopify.engineering"
---

Every distributed system eventually meets:

- a **slow** database connection,
- a **stalled** network link,
- a dependency that just **stops responding**.

**The code that handles those failures** is usually the **least-tested** part of the whole application, because **reproducing it on demand is hard**.

- You **can't easily** tell a real MySQL connection to add **300 milliseconds** of latency, or **drop half its packets**.
- **Mocking** the failure in a unit test tells you **nothing** about how your real **connection pool**, **timeouts** and **retry logic** behave under real, socket-level conditions.

Shopify's answer was a tool that sits **on the wire itself**, and **misbehaves on command**.

## A proxy built to misbehave

**Toxiproxy** is a small **TCP proxy**, written in **Go**.

- It sits **between a service and its dependencies** (a database, a cache, an internal API).
- By default, it's **entirely inert**, passing traffic through **unmodified**.

What makes it useful is a set of **"toxics"**, which can be **attached and removed at runtime**, through an **HTTP API**:

- added **latency** and **jitter**,
- **bandwidth** caps,
- **connection resets**,
- **slow closes**,
- full **timeouts**.

Because toxics are controlled **through an API**, not baked into config files, tests can **flip network conditions on and off mid-run**.

That simulates a dependency **degrading, and recovering**, while the system under test keeps running.

```text
# Point the app at the proxy instead of MySQL directly
toxiproxy-cli create mysql_proxy \
  --listen localhost:26016 --upstream localhost:3306

# Inject 1000ms of latency on all traffic through it
toxiproxy-cli toxic add mysql_proxy \
  --type latency --attributes latency=1000
```

## Testing failure paths deliberately, not by accident

Toxiproxy's value wasn't just simulating **one** bad connection.

It let engineers write **automated tests** that **assert on behaviour under degraded conditions**:

- Does the **connection pool** time out, and **recover cleanly**?
- Does a **retry storm** happen?
- Does a **circuit breaker** actually **open**?

That turned **resilience code**, which is otherwise only exercised during **real incidents**, into something with the **same test-coverage expectations** as ordinary business logic.

**Lightweight by design.** Toxiproxy runs as a **lightweight** local, or CI-adjacent, process. It doesn't need a full chaos-engineering platform.

So teams could adopt it in **ordinary test suites**, **without new infrastructure**.

## From internal tool to shared infrastructure

Shopify **open-sourced** Toxiproxy.

It's since been picked up broadly across the industry as a **standard** way to test **network resilience in CI**, whatever language or framework a team uses. **It just needs a TCP connection to intercept.**

That mirrors a pattern elsewhere in Shopify's engineering culture:

- **internal tools**, built to solve a **real, specific pain point**,
- get **generalized and released**, instead of kept private.

So the tool keeps **improving from outside contributions**, long after the original problem was solved.

## What a mid-size team can borrow

Toxiproxy sits in the network path, and injects **latency**, **resets** and **partitions**, so tests can see what production already knows: **dependencies lie**.

A mid-size version, in CI:

- run the **checkout path** with the **payment client delayed**,
- run it with **Redis refusing** connections,
- assert the **user-visible outcome** ("retry later"), **not** a 500 with a stack trace.

You **don't** need a mesh of toxics on day one. **One proxy**, in front of your **flakiest dependency**, teaches the team.

**Don't block every merge** on a full chaos suite. Pick the **top five dependency failures** from **last year's incidents**, and encode **those**.

**The tool is a fixture.** **The culture** is refusing to ship a call **without a named timeout, and a named fallback**.

That's what scales down to a **20-person** commerce team.

## How resilience testing goes wrong

**Asserting only on exception classes.** Tests that enable toxics, then assert **only** that some **exception class** was raised. Not that **money stayed consistent**.

**Leaving staging degraded.** **Leaving Toxiproxy in a degraded state** in a **shared staging** environment, so the next team spends a day debugging "staging is weird".

Borrow **ephemeral environments**, or a **clear reset**.

**Timeouts that hide retries.** **Client timeouts shorter than the toxic**, so you **never exercise retries**.

**Retries that duplicate captures.** **Retries without idempotency**, so a test that injects a delay **after sending** **duplicates a capture**.

Pair Toxiproxy with the **idempotency** lessons from Shopify's job stack.

## What to take away

- Simulate failures at the protocol layer (a proxy intercepting real TCP traffic), not only by mocking in application code. The two exercise very different code paths.
- Make failure conditions toggleable at runtime through an API, so tests can assert on both degradation and recovery, not just one broken state.
- Write real, automated tests for your retry, timeout and circuit-breaker logic. Treat resilience code with the same rigour as business logic.
- A narrowly scoped internal tool that solves one real problem well is often worth open-sourcing. The ecosystem around it can outlive the original use case.
