---
title: "Running Stripe's Compute on Kubernetes"
slug: "stripe-kubernetes-compute-platform"
description: "Why Stripe moved its compute platform onto Kubernetes, and the engineering work required to run a payments company's workloads on top of it safely."
publishedAt: "2026-03-25"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Kubernetes
  - Infrastructure
sources:
  - title: "Stripe Engineering Blog"
    publisher: "Stripe"
    url: "https://stripe.com/blog"
---

For years, Stripe ran its infrastructure on **internally built tooling**, layered over **bare virtual machines**.

It **worked**. But engineers increasingly had to **build and maintain it themselves**, instead of adopting it from a broader ecosystem.

As the number of **services**, and of **engineers deploying them**, grew, Stripe decided to move its compute platform onto **Kubernetes**.

That traded a **fully custom** system for an **industry-standard** one, with all the migration work that implies for a company that **can't tolerate downtime** in its core payments path.

## Why move off something that already worked

A homegrown deployment and orchestration system has a real cost that's **easy to underweight while it's still working**:

- every feature it **lacks** has to be **built in-house**,
- every operator who joins has to learn a system that **exists nowhere else**,
- the **ecosystem** of tooling, monitoring integrations and operational knowledge that grows up around a standard like Kubernetes **simply doesn't exist** for something bespoke.

**The bet was engineering leverage.** Stripe's move was largely a bet that standardizing on a system with a **large open-source community** would pay off in **engineering leverage** over the long run.

That was true even though the migration was **significant work**, with **no visible feature for customers** at the end.

## Migrating a payments company's workloads without downtime

Moving live services to a new compute platform **while they keep serving payment traffic** rules out moving everything at once.

Stripe migrated **incrementally**:

1. Move **one service** at a time.
2. **Validate it under real production traffic** on the new platform.
3. Only then move on to the next.

That mirrors the discipline Stripe applies to **online database migrations**:

- **dual-running** where necessary,
- **verifying behaviour matches** before fully cutting over,
- being willing to **move slowly** through a **long tail** of services, instead of rushing the highest-risk ones.

## What changes for engineers day to day

**The point wasn't Kubernetes for its own sake.** It was what standardizing **enables** for the engineers building on top:

- **A known pattern for new services.** A common, well-documented deployment model means new services follow a **known pattern**, instead of bespoke internal tooling.
- **Ecosystem solutions.** **Autoscaling** and **resource management** benefit from a large ecosystem of **existing solutions**, not custom-built equivalents.
- **Transferable knowledge.** **Operational knowledge transfers**. An engineer's Kubernetes experience from elsewhere carries over, instead of starting from zero at Stripe.

## The trade-off of adopting a general-purpose platform

Kubernetes is **general-purpose**, built for a huge range of use cases.

So some of its **defaults and abstractions** don't map perfectly onto a payments company's needs around:

- **reliability**,
- **compliance**,
- **workload isolation**.

**Building a safer layer on top.** Part of the work is building an **internal layer on top**: **policies**, **guardrails** and **platform tooling**.

That layer **constrains** Kubernetes's generality down to the **specific, safer subset** Stripe's workloads actually need, instead of exposing **full flexibility** to every service team.

## How running payments on Kubernetes goes wrong

A Kubernetes platform under a payments company still has to:

- **drain connections** without dropping a capture,
- **pin images**,
- explain **which pod talked to which datastore**.

**Cattle without a pedigree.** Treating pods as **disposable cattle**, while **PCI and audit** need a **pedigree** for each one.

A mid-size version:

- **immutable** deploys,
- **short-lived** credentials,
- **disruption budgets** that respect **in-flight work**, not just replica counts.

**Double retries.** **Sidecars that retry**, plus **an app that retries**, can **double charges** if idempotency is missing.

**Nodes removed mid-job.** The **cluster autoscaler removing a node** that held a worker **mid-job**. Use **preStop hooks**, and **queue visibility**.

**Missing egress rules.** **Network policies** that miss a **payment processor's IP** fail in **one availability zone's** egress path. It looks like "Stripe is down", when it's **you**. **Watch egress.**

**Noisy neighbours.** **Multi-tenant clusters** that also run **batch ML** will be a **noisy neighbour** for a latency target. **Isolate the money path.**

**What you can afford.** Stripe can build a custom compute platform. You can use **GKE or EKS** with:

- a **dedicated node pool**,
- **PodSecurity**,
- **no SSH**.

**Orchestration is part of the threat model.** The lesson worth borrowing isn't a control-plane clone. It's admitting that **orchestration is part of the threat model**.

Anyone who can **schedule a pod** in the payments namespace is **in the payments business**.

**RBAC reviews** belong on the **same calendar** as **key rotation**.

## What to take away

- Weigh the ongoing cost of maintaining custom infrastructure against the leverage of standardizing on a widely adopted platform. The custom system's cost is easy to underweight while it still works.
- Migrate compute platforms incrementally, service by service, with real production validation at each step, rather than in a single cutover.
- Expect to build a constrained, opinionated layer on top of a general-purpose platform, instead of exposing its full flexibility to every team.
- Treat a platform migration as an investment in engineer leverage and ecosystem access, not just a technical upgrade with no product payoff.
- Apply the same incremental, verify-before-cutover discipline to infrastructure migrations that you'd apply to a data migration. For a live system, the stakes are similar.
