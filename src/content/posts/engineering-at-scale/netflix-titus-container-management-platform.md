---
title: "Titus: Running Containers Alongside Instances Without Rewriting Everything"
slug: "netflix-titus-container-management-platform"
description: "How Netflix built Titus, its own container management platform on EC2, to bring containers into an infrastructure stack built around AWS instances."
publishedAt: "2025-10-30"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Containers
  - Cloud Infrastructure
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Titus"
    publisher: "Netflix Open Source"
    url: "https://netflix.github.io"
---

By the mid-2010s, Netflix's cloud infrastructure had matured around:

- **EC2 instances**,
- **autoscaling groups**,
- a deep set of tooling (**Spinnaker** for deployment, **Eureka** for service discovery, **Atlas** for telemetry).

All of it **assumed a service meant a fleet of virtual machines**.

**Containers** were becoming the industry's preferred unit of deployment, for good reasons:

- **faster startup**,
- **denser packing**,
- **more consistent** environments between development and production.

Netflix wanted those benefits **without throwing away** years of investment in instance-based tooling.

So instead of adopting an off-the-shelf orchestrator wholesale, it built **Titus**: a container management platform designed to run **on top of** the existing AWS and Netflix infrastructure, rather than replace it.

## Containers that speak the same network language

The defining design decision in Titus was giving containers **full AWS networking integration**.

- Each container gets its **own elastic network interface**.
- Each container gets **security group membership**, just like an EC2 instance would.

It doesn't live behind a separate container-networking **overlay**.

That meant containerized services could use:

- the **same VPC-level security policies**,
- the **same network isolation** model,
- the **same tooling**,

as instance-based services. No parallel networking stack that behaved differently, and had to be secured, monitored and debugged separately.

**The integration cost real effort.** That integration came at **real engineering cost**. It's considerably more work to give every container real AWS networking than to run a simpler overlay.

But it meant Titus could slot into Netflix's **existing security and compliance posture**, instead of becoming an exception needing its own review process.

## Mesos first, then Kubernetes-compatible APIs

Titus's scheduler was originally built on **Apache Mesos**, which provided the **resource-offer** model for deciding which containers to place on which hosts.

As **Kubernetes** became the industry's dominant scheduling API, Netflix moved Titus towards **Kubernetes compatibility** at the control-plane and API level.

Internal teams, and their tooling, could use **increasingly standard, Kubernetes-shaped interfaces**, even as the underlying implementation kept reflecting Netflix's own operational requirements.

That follows a pattern seen elsewhere at Netflix (like Keystone's move from Samza to Flink):

1. **Build** an internal solution first, to solve an immediate problem.
2. **Migrate** the implementation towards an industry standard once one matures.
3. **Don't** force every consuming team to migrate on day one.

## Batch and service workloads on one platform

Titus runs two very different kinds of workload:

- **Long-running services**, which must stay up, and be discoverable.
- **Batch and machine-learning jobs**, which run to completion, and are far more **tolerant of interruption**.

Supporting both on **one platform** let Netflix:

- **consolidate** its container infrastructure, instead of running separate systems for services and batch,
- let batch work **opportunistically** use capacity that would otherwise sit idle, waiting for peak service traffic.

That **shared-capacity** model is a meaningful efficiency win at Netflix's scale.

Streaming traffic has a strong **daily and weekly cycle**. Batch and ML training jobs can be scheduled to **soak up spare capacity** off-peak, instead of needing their own dedicated fleet.

## What a mid-size team can borrow

Titus existed because Netflix needed containers on AWS **before Kubernetes was the default**, with batch and service workloads sharing a fleet.

**Don't rebuild Titus.** Borrow the **workload split**:

- **services**, with service levels,
- **batch** work, which can be **preempted**,
- **quotas**, so a Spark-like job can't starve the playback APIs.

**Kubernetes, plus the cluster autoscaler, plus PriorityClasses**, is the mid-size version.

## How container platforms go wrong

**Image sprawl and slow pulls.** At scale, a thundering herd of new tasks after a deploy **hammers the registry**. **Mirrors**, and **smaller images**, matter as much as the scheduler.

**Ignoring availability zones.** Assuming the container scheduler understands your **availability zones** the way your **stateful data layer** does.

Schedule poorly, and you concentrate load on **one zone's cache**. Borrow **topology-aware placement** for anything chatty.

**No owned contract for tasks.** Titus taught that a **platform team must own the contract** for tasks (CPU, memory, networking, IAM). Otherwise every team rebuilds it.

**Unlimited burst requests.** If developers can request **unlimited burstable CPU**, they will, and **noisy neighbours** return.

Show teams their **actual usage versus their requests**, and **reclaim slack**.

**Custom schedulers for romance.** **Custom schedulers** are justified when the cloud's scheduler can't express a constraint you've **already measured**. Not because a blog post made Borg look romantic.

## What to take away

- When adopting a new deployment unit (like containers), check what existing tooling and security posture it must integrate with, before choosing an architecture that ignores that context.
- Build towards industry-standard APIs over time, instead of forcing a big-bang migration away from a working internal solution.
- Consolidate batch and service workloads on shared infrastructure, where their resource patterns complement each other.
- Expect deep integration (like native cloud networking for containers) to cost more engineering up front. Budget for it deliberately, instead of defaulting to a simpler overlay and hoping it's enough.
