---
title: "Airbnb's Long Road From a Rails Monolith to Services"
slug: "airbnb-rails-monolith-to-services-migration"
description: "Airbnb's honest account of splitting its Rails monolith into services, the sprawl it caused, and the platform investment that fixed it."
publishedAt: "2025-08-29"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Microservices
  - Ruby on Rails
---

Like most successful startups of its time, Airbnb began as a single Ruby on Rails application, known internally as **Monorail**.

That monolith let a small team move fast: one codebase, one deploy, and no network calls between features.

It also did exactly what monoliths do as a company grows. As engineering headcount climbed into the hundreds, and the codebase kept collecting unrelated features:

- the test suite slowed to a crawl,
- deploys became a coordination bottleneck across dozens of teams,
- ownership blurred, until it was genuinely unclear which team was responsible for a given piece of logic.

## The move to services, and what it cost

In the mid-2010s, Airbnb began breaking Monorail into **services**. Most fast-growing engineering organizations make this move, for similar reasons:

- independent deploys,
- clearer ownership,
- teams choosing their own release pace, without blocking each other.

What made Airbnb's account stand out was how frankly its engineering blog described the downside.

Without strong standards for how services should be built, monitored and run, the company ended up with **many inconsistently built services**. Some were well instrumented and owned. Others were closer to orphaned code, with no clear on-call owner.

The result was a new kind of complexity:

- more network calls,
- more places for cascading failures to start,
- harder debugging across service boundaries,

all without a matching improvement in team speed. Airbnb's engineers called this plainly: **microservices sprawl**.

## Fixing sprawl with platform investment

Airbnb didn't respond by abandoning services and going back to the monolith wholesale. They treated it as a gap in **tooling and standards**, not in strategy. They invested in:

- **a service creation platform**: standard templates for setting up a new service correctly from day one,
- **consistent RPC conventions**, using Thrift for typed communication between services,
- **clearer expectations** around ownership and on-call.

They also merged or retired services where the cost of running them separately clearly outweighed the benefit of splitting them out. That echoed a wider industry conversation at the time about "majestic monoliths", most associated with Shopify's public stance on staying largely monolithic.

Airbnb's data infrastructure grew out of the same pressures. **Airflow**, the workflow orchestrator Airbnb built and later open-sourced, was created largely to manage the growing web of batch jobs and data pipelines that came with a more distributed system. It became one of Airbnb's most widely adopted contributions to the wider engineering community.

## What broke as they scaled

Monorail's pain was concrete: a shared test suite and a shared deploy train. Splitting into services **moved the pain into the network**.

- A page that used to make a few ActiveRecord queries now made a chain of remote calls.
- Timeouts had to be chosen.
- Retries without idempotency duplicated side effects.
- Without a request ID, a user-facing 500 error meant an hour of grepping across logs.

Half-finished extractions left "strangler" seams: the monolith still owned the source of truth, while services cached or double-wrote the data. That produced classic consistency bugs around bookings, messaging and pricing.

**Sprawl also had a staffing shape.** A service created to speed up one team became unowned after a reorg. Without a service catalogue, service-level objectives, and a standard for authentication and authorization on every Thrift endpoint, the platform team spent its time on the worst one-off snowflakes.

Airbnb's later investment in service templates, service conventions and retiring low-value services was an admission that the first wave of splits optimized for team independence, without pricing in the operational tax.

**Data lagged behind too.** Batch jobs that once read the monolith's tables now had to subscribe to events, or query new stores. That's the world Airflow grew up in: not just "schedule my ETL", but "the company is now a graph of jobs and services, and cron can't see the graph".

## The same idea for a smaller team

Extract a service only along a line that already hurts:

- a bounded domain with a clear owner,
- a part with its own scaling profile (search, payments, messaging),
- a deploy bottleneck that's measurably blocking other teams.

Keep a **modular monolith** for everything else: separate packages, APIs and test boundaries inside one deploy.

Standardize RPC, logging and on-call *before* the fifth service. Track how many services you have, and how many are orphaned.

If you can't name its on-call owner and its service level, it isn't a service yet. It's just a repo.

## What to take away

- Don't split a monolith until deploy contention or team coordination is actually slowing you down. Splitting for its own sake adds network complexity you don't need yet.
- Build the paved-road tooling (service templates, RPC conventions, on-call standards) before creating services in bulk, not after sprawl has set in.
- Track service count and ownership clarity as a cost the organization pays, not a badge of architectural maturity.
- Be willing to merge low-traffic or thinly owned services back together. Decomposition isn't a one-way door, and reversing part of it is sometimes right.
