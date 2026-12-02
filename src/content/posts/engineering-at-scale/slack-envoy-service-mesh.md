---
title: "Standardizing on Envoy: How Slack Tamed Service-to-Service Traffic"
slug: "slack-envoy-service-mesh"
description: "Why Slack adopted Envoy as a common proxy layer for internal service traffic, replacing a patchwork of per-service networking logic."
publishedAt: "2026-02-11"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Envoy
  - Service Mesh
  - Microservices
sources:
  - title: "Slack Engineering Blog"
    publisher: "Slack"
    url: "https://slack.engineering"
  - title: "Envoy Proxy"
    author: "Matt Klein"
    publisher: "CNCF"
    url: "https://www.envoyproxy.io"
---

As Slack's backend grew from a smaller set of services into a much larger collection of **independently deployed** ones, the logic governing **how services talked to each other** had accumulated **unevenly**:

- **retries**,
- **timeouts**,
- **load balancing**,
- **circuit breaking**,
- **observability**.

Some of it lived in **shared libraries**. Some was **reimplemented per service**. Some existed only as **informal convention**, applied inconsistently by different teams.

That's a common, quietly dangerous state for a growing services architecture.

It works, until a service with **slightly different retry behaviour**, or a **missing timeout**, turns a routine dependency hiccup into an **incident**.

And diagnosing why means reading the specific networking code of whichever service happens to be misbehaving that day.

## The cost of per-service networking logic

The core problem isn't any **single** service getting it wrong.

It's that a large organization inevitably ends up with **dozens of subtly different implementations** of the same handful of concerns, each with its own **bugs** and **blind spots**.

A change to **retry policy**, or a new requirement for **consistent distributed tracing**, meant touching **every service individually**, in whatever language and framework each used, instead of making the change **once**.

That kind of **duplicated, drifting** logic is exactly what a **service mesh** is designed to eliminate.

## Envoy as the common data plane

**Envoy** is a high-performance **proxy**, originally built at **Lyft**, and later donated to the **CNCF**.

It sits **alongside each service instance**, and handles exactly this class of concern, **configured consistently**, not reimplemented per service:

- **routing**,
- **load balancing**,
- **retries and timeouts**,
- **circuit breaking**,
- rich **observability** into every request.

Slack's adoption of Envoy as a **standard proxy layer** for internal service-to-service traffic meant networking behaviour stopped being something **every team had to get right independently**.

It became **infrastructure** the **platform team** could own, configure and evolve **centrally**.

```text
service A --> Envoy sidecar --> Envoy sidecar --> service B
                 (retries, LB,       (same policy,
                  timeouts,           enforced once,
                  observability)      not per-service)
```

**Language-independent.** Envoy sits at the **network layer**, not inside application code. So it works **the same way** whatever language or framework a service is written in.

That matters in an organization where services **don't all share one stack**.

**Sidecars, not a central hop.** Deploying it as a **sidecar**, alongside each service, rather than a **shared central proxy tier**, also meant one Envoy instance failing affected **only its own service**.

It didn't create a **new single point of failure** for everything routing through a central hop.

## The observability payoff

One of the most immediate side effects of standardizing on a common proxy layer is **visibility**.

With **every** service-to-service call passing through Envoy, Slack gained **consistent metrics, logging and tracing** for internal traffic, **without** every team separately instrumenting its own service.

That **uniform** data made it dramatically easier to see **where latency actually came from**, across a call chain spanning many services.

The alternative is piecing together **partial, inconsistently instrumented** signals from whichever services happened to have good observability already.

## How a mesh goes wrong

Envoy at Slack is about **uniform** timeouts, retries, TLS and observability between services, **without every language rewriting that stack**.

A mid-size version: a **sidecar**, or a **shared HTTP client library**, with those defaults, **before** adopting a full mesh.

**Meshes fail when they become a second network nobody understands.**

**Retry amplification.** **Retry amplification** through the mesh: **Envoy** retries, the **app** retries, the **gateway** retries, and a slow dependency is suddenly at **9× load**.

Set **retry budgets**, and require **idempotency**.

**Control-plane pushes.** A **control-plane push** that **reloads all proxies** and **drops connections**. For Slack-like systems, that means a **reconnect storm**. **Stage config changes.**

**mTLS breaking unknown callers.** **mTLS** that breaks a debug path, or a data job that **wasn't in the identity catalogue**. **Inventory every caller.**

**Outlier detection ejecting healthy pods.** **Outlier detection** can **eject healthy pods** during a brief GC pause, and **shrink capacity**.

**Sizing the decision.** Slack's size justifies a **dedicated mesh team**. A **30-person** backend organization may get **80% of the value** from:

- a **gateway**,
- **client defaults**,
- **tracing**.

If you **do** adopt Envoy, treat the **bootstrap config** as **production code**, with tests that **fail** if a service has **no timeout**.

**Mesh metrics should be the first pane** you look at in an incident. Otherwise you've added a hop you **can't see**.

## What to take away

- When networking concerns (retries, timeouts, load balancing) are reimplemented in every service, treat that duplication as a reliability risk, not just inefficiency. Inconsistent behaviour across services is where cross-service incidents come from.
- A sidecar proxy lets you standardize networking behaviour across services in different languages and frameworks, without asking every team to adopt a shared library.
- The observability payoff of a common proxy layer is often worth as much as the reliability payoff. Uniform tracing and metrics across all internal traffic beat whatever instrumentation each service happened to have.
- Prefer per-instance sidecars over a shared central proxy tier where you can. A single proxy failure then stays scoped to one service, instead of becoming a single point of failure for everything.
