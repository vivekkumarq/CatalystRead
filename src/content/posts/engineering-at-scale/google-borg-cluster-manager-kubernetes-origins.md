---
title: "Borg: The Cluster Manager That Quietly Became Kubernetes' Blueprint"
slug: "google-borg-cluster-manager-kubernetes-origins"
description: "Inside Borg, Google's internal cluster manager, and how its ideas about scheduling, priority, and bin packing became the design for Kubernetes."
publishedAt: "2025-12-30"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Kubernetes
  - Cluster Management
sources:
  - title: "Large-scale cluster management at Google with Borg"
    author: "Abhishek Verma et al."
    publisher: "EuroSys 2015"
    url: "https://research.google"
---

Long before Kubernetes existed as an open-source project, Google ran essentially **all** of its production workloads (search, Gmail, internal infrastructure, everything) on a cluster management system called **Borg**.

Google didn't describe it publicly in detail until a 2015 EuroSys paper, *Large-scale cluster management at Google with Borg*.

By then, Borg had already been running for roughly a decade, at a scale most companies still haven't reached:

- **hundreds of thousands** of jobs,
- across many clusters,
- each spanning **tens of thousands** of machines.

## Cells, jobs and tasks

Borg's vocabulary:

- **Cells**: sets of machines managed as a unit.
- **Jobs**: what users submit, made up of one or more **tasks**.
- **Tasks**: run inside containers on those machines.

Two components split the work:

- The **Borgmaster** is central. It tracks the cluster's state, and makes scheduling decisions.
- The **Borglet** runs on every machine. It manages the containers on that node, reports status back, and handles task lifecycles locally.

One place holds cluster-wide state and intent. Many places actually execute, and report back. Modern cluster orchestration still has exactly that shape.

**The scheduler's hard tension.** Borg's scheduler had to reconcile two competing goals:

- **Pack workloads tightly**, so hardware is used efficiently. At Google's scale, idle capacity is wasted money.
- **Leave enough headroom** that latency-sensitive production services aren't starved by lower-priority batch work.

It handled this with:

- a **priority and quota** system,
- a distinction between latency-sensitive **"prod"** jobs and best-effort **batch** jobs,
- **resource reclamation**: estimating each task's *actual* usage, rather than trusting its requested reservation, and using the difference to fit in extra lower-priority work.

## Failure as a routine event

At Borg's scale, machine failures, kernel upgrades and hardware maintenance aren't exceptional. They're **routine background noise** the system has to absorb without operators stepping in.

Borg assumes tasks will be **killed and rescheduled** elsewhere regularly, and job configurations are expected to cope with that.

That pushed application authors towards **stateless, restart-tolerant** service design as the default, not the exception.

Netflix's chaos engineering pushed the same discipline, through deliberate failure injection rather than an architectural assumption.

## From Borg to Omega to Kubernetes

Google built an intermediate system, **Omega**, which explored a more decentralized, optimistic-concurrency approach to scheduling. Some of its ideas later fed back into Borg.

The more consequential line runs **from Borg to Kubernetes**.

When Google open-sourced Kubernetes in 2014, it was built explicitly by engineers who had worked on Borg and Omega. They carried over concepts like:

- **pods** (Borg's grouping of tasks, generalized),
- **declarative desired-state** configuration,
- a scheduler that separates **"what should run"** from **"where it's running now"**.

Kubernetes' original internal codename, **"Seven"**, was a nod to the Star Trek Borg character Seven of Nine. A fairly direct acknowledgement of its ancestry.

The difference wasn't the core ideas, which Google had already validated internally for a decade. It was making them available as an **open, vendor-neutral** system the rest of the industry could run.

## What broke as they scaled

**Static machine assignment wastes a fleet.** Borg (Verma et al., EuroSys 2015, describing a system that had already run for years) schedules jobs as tasks into cells, with priorities, so production and batch share machines. Failure is normal, and the scheduler simply resubmits.

What broke naive cluster use was:

- **stranded CPU**,
- **noisy neighbours**,
- **humans placing binaries** by hand.

Omega, and then Kubernetes, exported a Borg-like API (pods, declarative desired state) **without copying Borg's internals**.

**Kubernetes isn't Borg at Google scale.** Borg had years of admission control, production-versus-batch mixing, and a different control plane.

What breaks Kubernetes deployments that copy the idea:

- treating the API server as infinitely scalable,
- running a mix of experiments and production with no priority classes.

**Resource estimation still matters.** Borg's "guess, then measure" approach to resources still matters: requests versus limits, eviction, and overcommitting.

The paper is careful to say Kubernetes is **inspired by** Borg. It isn't a source drop.

## The same idea for a smaller team

- One Kubernetes cluster.
- Resource requests that aren't fiction.
- Liveness and readiness probes.
- A scheduler that reschedules work off dead nodes.
- Don't mix batch ML training with latency-critical serving without quality-of-service classes.
- Nomad, or a cloud scheduler, is fine too.

Read the Borg paper for its **ideas** (cells, priorities, reclaiming idle production headroom), not to reimplement Borg.

## What to take away

- Separate "what should be running" (the declaration) from "make it actually run" (the execution loop). That split is what makes self-healing systems tractable.
- Design for routine failure, not exceptional failure. If restarts and reschedules are rare in your system, they'll be handled badly when they happen.
- Distinguish latency-sensitive workloads from best-effort batch work explicitly, and let the scheduler use that to pack resources efficiently.
- Validate an architecture internally, at real scale, before generalizing or open-sourcing it. Borg had a decade of production hardening before Kubernetes existed.
