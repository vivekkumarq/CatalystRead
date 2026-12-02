---
title: "Cells and Shuffle Sharding: Amazon's Approach to Containing Blast Radius"
slug: "amazon-cell-based-architecture-shuffle-sharding"
description: "How AWS uses cell-based architecture and shuffle sharding to keep one customer's or one partition's failure from taking down everyone else."
publishedAt: "2025-10-29"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - AWS
  - Reliability
---

A large multi-tenant service has a structural risk that's easy to underinvest in.

If the whole fleet shares the same infrastructure, then a bug, a bad deploy, or one misbehaving customer's traffic can, in the worst case, degrade the service for **every customer at once**.

AWS's answer, described in several of its Builders' Library articles, rests on two related ideas:

- **Cell-based architecture** limits how much of the system any one failure can reach.
- **Shuffle sharding** limits how far any one customer's problem spreads to others.

## Cells: partition the whole system, not just the data

Cell-based architecture splits a service into several **independent, self-contained copies**, called **cells**.

- Each cell handles a subset of the traffic or customers.
- Crucially, a failure inside one cell **stays inside that cell**, instead of spreading to the whole fleet.

That's different from ordinary horizontal scaling, which just adds capacity to a shared pool without limiting how far a fault can spread through it.

A **router** sits in front of the cells. It's deliberately kept as simple and reliable as possible, because it's the one component that spans every cell. A bug there would defeat the whole point of isolation.

The trade-off: you accept **operational complexity** (many independent deployments to manage, monitor and keep in step), in exchange for a **hard ceiling on blast radius**. Even a severe bug that takes out a whole cell only affects the customers assigned to that cell, not the whole service.

## Shuffle sharding: give every customer a unique combination

Cells alone still leave a gap.

Say you have eight cells, and assign customers to them at random. A bad cell still takes down every customer assigned to it. If cells are large, that's a meaningful share of your customers.

**Shuffle sharding**, an idea popularized by AWS engineer Colm MacCárthaigh, refines this. Each customer is assigned not to one shared cell, but to a **unique, random combination** of resources drawn from a larger pool.

With enough possible combinations, most customers end up with a combination that barely overlaps with any other particular customer's.

The effect: two customers may both be hit by the same resource failing. But the set of customers who share *both* of two independent failure points shrinks combinatorially.

So a "noisy neighbour", or a resource failure, tends to affect a small, mostly unique slice of customers, rather than a large shared block.

This is the technique behind resilience improvements in services like **Amazon Route 53**, where shuffle sharding limits how many customers a DNS problem can hit at the same time.

## Isolation as a first-class design goal

What ties cells and shuffle sharding together is one philosophy:

- **Assume failures will happen somewhere, regularly.**
- **Shape the system so they stay small and contained**, rather than trying to prevent every possible failure.

That's a meaningfully different stance from just adding redundancy, or making each component more reliable. It accepts that perfect reliability isn't achievable, and optimizes for **how much damage an inevitable failure can do**.

## What broke as they scaled

**Cells fail at the seams.** A shared cache, a global identity service, or a "temporary" cross-cell admin tool becomes the path that takes every cell down together.

The Builders' Library pieces on blast radius keep coming back to this: the router, and any shared dependency, must be **simpler and more reliable than the cells**. Otherwise cellular architecture is just a drawing.

**Deployments are another seam.** A pipeline that pushes to all cells at once defeats the isolation. Staggered deploys, one cell first, are part of the design.

**Shuffle sharding's combinatorics have a cost.**

- With customers spread over overlapping sets of replicas, capacity planning and "which hosts do we page?" get harder.
- Debugging one customer's bad traffic means understanding a unique subset of the fleet.

MacCárthaigh's explanations of shuffle sharding (including Route 53's use) stress that you **still need per-shard limits**, so one customer can't burn through their whole replica set. Isolating *assignment* isn't the same as isolating *load*.

**Choosing the number of cells is hard.**

- Too many tiny cells multiply the toil: N sets of dashboards, N schema migrations.
- Too few make each failure too large.

The real scaling work is choosing N from the maths of customer impact, not from a slogan.

## The same idea for a smaller team

- Split production into **two independent stacks**. Even two Kubernetes namespaces with no shared Redis counts.
- Put a **dumb router** in front: by cookie, tenant ID or coin flip.
- **Deploy to one stack first.**
- If one tenant can ruin a shared worker pool, give each tenant a shuffled subset of workers, not the whole pool.
- Avoid a "shared everything" cache in front of both stacks.

You don't need Route 53's scale to use the idea.

## What to take away

- Partition your system into independent cells if one fault taking out 100% of traffic is unacceptable. Even a handful of cells meaningfully caps the blast radius.
- Keep any routing layer that spans the cells as simple as possible. It's the one piece that can undo your isolation if it breaks.
- Consider shuffle sharding (random, overlapping but mostly unique assignments) wherever a shared pool has a noisy-neighbour risk.
- Design explicitly for containing blast radius, not just preventing faults. Both matter, but only one of them bounds your worst case.
