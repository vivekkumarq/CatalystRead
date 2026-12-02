---
title: "Canonical Log Lines: One Wide Event Instead of Scattered Logs"
slug: "stripe-canonical-log-lines-observability"
description: "Why Stripe engineers emit a single structured log line per request instead of many scattered ones, and how it changes debugging at scale."
publishedAt: "2025-06-18"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Observability
  - Logging
sources:
  - title: "Canonical Log Lines"
    author: "Brandur Leach"
    publisher: "brandur.org"
    url: "https://brandur.org"
  - title: "Stripe Engineering Blog"
    publisher: "Stripe"
    url: "https://stripe.com/blog"
---

A typical request through a service-oriented backend produces **dozens of log lines**:

- one when a handler **starts**,
- one for each **database query**,
- one for each **downstream call**,
- one for each **branch** someone thought was worth noting.

Each line on its own is **cheap** to write, and easy to reason about.

Together, across a system handling a lot of requests through many services, they become **close to useless** at exactly the moment you need them most: when **one specific request** failed or was slow, and you need to **reconstruct what happened** to it.

Stripe engineers, most notably **Brandur Leach**, have written about a pattern that fixes this directly: the **canonical log line**. That's **one comprehensive, structured line per request**, instead of many fragments.

## The problem with scattered logs

When a request's story is spread across dozens of lines, reconstructing it means **finding all of them**:

- in the **right order**,
- **correctly attributed** to that one request,
- often across **several services** and **log stores**.

**Request IDs help.** But even with a shared ID, an engineer debugging an incident is stuck **grepping**, and **mentally re-assembling a timeline**, instead of just looking at the answer.

**Scattered logs are also expensive.** High-cardinality debug statements sprinkled through a codebase generate **enormous log volume**. Most of it is **never read**, but it still costs **storage** and **ingestion**.

## One wide event, emitted once

The canonical log line **inverts** this.

**Step 1: collect facts as the request runs.** Instead of logging at each point of interest, code **adds key-value facts** to a **shared context object** as the request executes:

- which **cache** was hit,
- how long each **downstream call** took,
- which **feature flags** were active,
- which **account** made the request,
- the final **response status**.

**Step 2: emit one line at the end.** **Only at the very end** of the request is **one line** emitted, containing **every one** of those fields.

**One request, one line.** But a **wide** one: potentially **dozens of fields** in a single structured record.

```text
at=info method=POST path=/v1/charges account=acct_1a2b3c
status=200 duration_ms=142 db_queries=3 db_time_ms=18
cache=hit downstream_fraud_ms=41 idempotency_key=hit
```

## Why this beats scattered logs

**Debugging becomes a query, not an assembly job.** Because every field lives on the **same line**, an engineer can ask:

> "Show me every request in the last hour where downstream fraud latency was over 200 ms and the response was a 500."

That's a **single filter**, with **no joining** of log lines from different points in the code.

**It suits columnar log tools.** A **wide, structured event** is far more useful in **columnar** analysis tools than free-text lines that must be **parsed** one by one.

**Log volume drops.** With exactly **one line per request** instead of many, total log volume tends to **drop**, even as the **useful information per request goes up**.

### Implementation is mostly plumbing

The pattern is **architecturally simple**. **The hard part is discipline.**

- **Middleware**, or a **request-scoped context object**, must be threaded through **every layer** of the codebase.
- Then any function, at any depth, can **attach a fact** to the eventual canonical line, without passing a logger through every call.

Wiring this in consistently across a large codebase, and getting engineers into the habit of **adding a field** instead of reaching for a **one-off log statement**, matters more than **which storage backend** you choose.

## How logging goes wrong without canonical lines

Canonical log lines put the whole request (status, actor, latency breakdown, IDs) on **one line**. So a grep during an incident reads like **a story**, not a **scavenger hunt**.

**Micro-logs and unaffordable tracing.** **15 JSON micro-logs per request**, with **uncorrelated IDs**, and a **tracing system** that was too expensive to sample at 100% when you needed it.

A mid-size version: **one line per request at the edge of each service**, with a **request ID** you already return to the client.

**Exploding cardinality.** **High-cardinality fields** on the line (like a **raw URL containing IDs**) explode log volume and cost. Then someone **turns logging down during the incident**. **Bound the fields.**

**Personal data creeping in.** **Personal data**: emails and card last-fours sneaking onto the line "for support". **Redact or hash** them, or you'll build a **second, illegal data warehouse**.

**Logs don't replace metrics.** **Canonical lines don't replace metrics.** They explain **a single bad request**. Pair them with **RED metrics** (rate, errors, duration).

**Logging only errors.** If you **only log errors**, you can't compare against a **success that was slow**.

- **Sample** successes if you must.
- But keep **100% of money-path lines**.

**Start at the gateway.** Stripe's style is **boring on purpose**. Adopt it in the **API gateway first**.

**The real test.** When a customer pastes a **request ID** into a ticket, you should **jump to one line**. If you can't, your observability is a **dashboard of averages**, and averages don't refund people.

## What to take away

- Emit one structured event per unit of work (a request, a job, a batch), instead of many scattered log lines for it.
- Thread a request-scoped context object through your call stack, so any layer can attach fields without owning the final log call.
- Prefer wide, flat, structured fields over free-text messages. They're queryable without parsing.
- Log timing and status for every downstream dependency on the same line as the overall request outcome, not on a separate line you'll have to correlate later.
- Once a canonical line exists, treat scattered debug logging as a smell. Most of what a stray log statement would tell you should already be a field on the wide event.
