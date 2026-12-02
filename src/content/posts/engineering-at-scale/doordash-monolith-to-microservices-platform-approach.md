---
title: "DoorDash's Break From the Monolith: A Platform-First Migration"
slug: "doordash-monolith-to-microservices-platform-approach"
description: "How DoorDash extracted its logistics and dispatch systems from a Django monolith first, and built a service platform to avoid microservices sprawl."
publishedAt: "2026-03-19"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Microservices
  - Platform Engineering
---

Like most startups, DoorDash began with a single **monolithic Python application** built on Django. One codebase handled:

- consumer ordering,
- merchant management,
- the logistics engine matching Dashers to deliveries.

That worked while the company was small.

But DoorDash's core problem, **real-time matching** across a three-sided marketplace of consumers, merchants and Dashers, has a completely different performance and scaling profile from serving a merchant's menu page.

As order volume grew, and the engineering organization grew with it, the monolith became:

- a genuine **scaling bottleneck**,
- a drag on **team speed**, as unrelated teams kept colliding on the same codebase and deploy pipeline.

## Extract the highest-value piece first

DoorDash didn't attempt a full rewrite. Its engineering blog describes a **phased migration**, starting with the components that had the most distinct, independently scalable workload: above all, **logistics and dispatch**.

The assignment algorithm that matches Dashers to orders (weighing estimated arrival times, and batching several orders into one trip) is a real-time optimization problem. Performance-wise, it has little in common with rendering a storefront page.

Giving it **its own service boundary** meant it could be scaled, deployed and improved independently, without dragging unrelated request paths through the same release cycle.

## Build the platform before the sprawl

DoorDash had watched peers, Airbnb among them, suffer badly from uncoordinated **microservices sprawl**.

So it invested deliberately in an **internal service platform**, instead of letting each team build services its own way. That meant standardizing:

- how services are created,
- how they're deployed,
- how they're observed,
- how they talk to each other (largely over **gRPC** internally).

Consistent tooling was a **prerequisite** for splitting the monolith, not something bolted on after dozens of inconsistent services already existed.

## Observability and compatibility during the transition

Splitting a monolith into services doesn't remove complexity. It **moves** it.

A single in-process function call becomes a network call that can fail, time out, or arrive out of order.

DoorDash has written about the investment this needed:

- **distributed tracing** and observability, to debug requests that now span many services instead of one call stack,
- **backward compatibility** and **contract testing** between services, so consumer and merchant apps kept working throughout the migration, instead of breaking in production.

## Regional isolation for a regional business

Delivery logistics are inherently **local**. A Dasher in one city has no bearing on an order in another.

So DoorDash, like other fast-growing marketplaces, has discussed **geographic or cell-based partitioning** of infrastructure. A regional infrastructure problem stays contained to that region, instead of cascading across the whole platform.

## What broke as they scaled

**The monolith hit the usual walls**: deploy contention, logistics tangled up with the consumer product, and a scaling profile that didn't match a single web app.

Extracting dispatch and logistics first wasn't ideology. It was the domain with the harshest latency demands, and the most distinct scaling.

**A naive split gives you snowflakes.** What goes wrong in a naive split is a hundred snowflake services. DoorDash's platform-first approach (templates, a paved RPC path, observability, and later regionalization) is the same lesson Airbnb learned: **standards before sprawl**.

**Regional isolation fits a physically local business.** One global shared database for "who's delivering in Springfield?" is a blast-radius and latency mistake.

But regionalizing too early duplicates operations. The platform has to make adding a second region a **config change**, not a research project.

**The transition lasts longer than anyone budgets.** Compatibility during the transition (dual reads, feature flags, the monolith acting as a facade) always outlives the budget. Treat it as a product, with an end date.

## The same idea for a smaller team

- **Modularize inside** Django (or whatever your monolith is), until one bounded area has its own scaling needs, or its own team.
- **Extract that one.**
- Provide a **template** (like a cookiecutter) for the next service, before the fifth volunteer builds their own.
- Keep a **service catalogue**.
- **Regionalize** when one region's outage really shouldn't take down another. Not because "multi-region" looks good on a slide.

## What to take away

- Extract the part of your monolith with the most distinct scaling or performance profile first, not necessarily the easiest part.
- Build the internal platform and tooling for creating and running services before dozens of teams invent their own conventions.
- Invest in distributed tracing as soon as you start splitting services, not after debugging across service boundaries has already become painful.
- Partition infrastructure along your business's real geographic or logical boundaries to contain blast radius, if your workload has a natural regional shape.
