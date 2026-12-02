---
title: "Teletraan: How Pinterest Made Deploys Safe and Self-Service"
slug: "pinterest-teletraan-deploy-system-safe-rollouts"
description: "Pinterest built Teletraan to let any engineer deploy their own service safely, with staged rollouts and fast rollback replacing manual, ops-gated pushes."
publishedAt: "2025-07-15"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Deployment
  - Infrastructure
sources:
  - title: "Pinterest Engineering Blog"
    publisher: "Pinterest"
    url: "https://medium.com/pinterest-engineering"
---

As Pinterest's engineering organization grew, so did:

- the number of **services**,
- the number of **engineers** who needed to ship changes to them.

**The deploy process itself** became a real bottleneck.

Pushing code to production had leaned on **scripts** and **manual coordination**. That worked fine when a small team owned a handful of services.

It broke down once **dozens of teams** needed to deploy **independently and safely**, without waiting on a central operations team to babysit every push.

Pinterest built **Teletraan**, an internal deploy system later open-sourced, to make deploys a **self-service, largely automated** part of an engineer's workflow, instead of a manually gated event.

## Self-service, without giving up safety

**Any deploy system used by many independent teams** faces a core tension: **autonomy versus blast radius**.

- **Give every engineer full control** over pushing to production, and a bad deploy can take down a service, with **no guardrails**.
- **Keep deploys centrally gated**, and a small operations team becomes a **bottleneck** for every team in the company.

**Teletraan's answer:**

- give engineers a **self-service** web interface and API to deploy their own services,
- but build the **safety mechanisms directly into the deploy path**:
  - **staged rollouts**,
  - **health checks**,
  - **automatic pause on failure**.

So safety **didn't depend** on a person reviewing every push before it happened.

## Staged rollouts, not all-at-once pushes

Instead of pushing a new build to the **entire fleet** at once, Teletraan deploys **in stages**:

1. A small **canary** group of hosts gets the new build first.
2. Then progressively **larger percentages** of the fleet.
3. The deploy **pauses automatically** between stages if error rates, or other health signals, degrade.

So a bad build's damage is **contained to a small slice** of traffic, and **caught by automated monitoring** before reaching most production hosts.

A mistake in one deploy doesn't immediately become an **outage for the whole service**.

```text
Stage 1: canary hosts (small %)   -> monitor health
Stage 2: expanded rollout (larger %) -> monitor health
Stage 3: full fleet                -> monitor health
  any stage: health regression -> pause / auto-rollback
```

## Rollback as a first-class, fast operation

A staged rollout only helps if catching a bad deploy early turns into a **fast recovery**.

So Teletraan made **rolling back** to a previous known-good build **just as easy and fast** as rolling forward.

An engineer (or an automated health check) triggering a rollback **shouldn't** face a slower, more manual process than the deploy that caused the problem.

Treating rollback as a **routine, well-tested** path, not a rare emergency procedure, meant engineers could deploy **more confidently**. A mistake became a **quick, low-drama fix**, not an incident needing manual intervention.

## Integrating with the rest of the fleet

Teletraan managed deploys across Pinterest's fleet of hosts and **autoscaling groups**.

So it had to stay aware of the **wider infrastructure state**:

- which hosts **existed**,
- which were **healthy**,
- which were being **replaced** by autoscaling.

It couldn't be an isolated tool, disconnected from host management.

That integration meant a deploy could correctly target the **current, live set** of hosts for a service, even as the fleet **changed shape dynamically**.

That's a much harder problem than deploying to a **static, manually maintained** list of servers.

## How safe-rollout systems go wrong

Teletraan-style deploy tools encode what humans forget at 2 a.m.: **stage, canary, pause, rollback**.

A mid-size version: a **mandatory production canary**, with an **automatic halt** on error-rate or latency changes. Even if the "system" is just a script around Kubernetes rollouts.

**Ignored dashboards.** A **dashboard nobody looks at**, because the halt thresholds were **noisy**, and engineers learned to **skip** them.

**Canaries that miss the real users.** Canaries that only reach **internal staff**, while the bug lives with **one regional ISP**, or **one mobile app version**.

**Config bypassing the pipeline.** **Configuration deploys** that bypass the binary pipeline. A flag, or a traffic rule, can take the site down **without a Teletraan record**.

Borrow **one control plane** for **both code and config**.

**Sticky sessions skewing metrics.** **Partial rollouts plus sticky sessions**: some users never leave the canary, others never enter it, which **ruins the metrics**.

**Long-lived connections.** **Connection draining** for pin uploads, or long-lived connections, needs **extra time**.

**Hotfixes that skip stages.** If deploy permissions are broad, a well-meaning **hotfix will skip stages**. Make **two-person review** the default for accelerating a production rollout.

**The real value is memory.** Teletraan's real value is **memory**:

- the **last known good** build,
- the **diff**,
- the **owner**.

If your system can't name **who shipped**, and **how to revert in one command**, you don't have safe rollouts yet. You have hope, plus git.

## What to take away

- Make safety mechanisms (staged rollout, automated health checks, pausing on regression) part of the deploy pipeline itself, not a manual review step that becomes a bottleneck as you grow.
- Roll new builds out in stages, starting with a small canary group, so a bad deploy's blast radius is contained and caught before it reaches most of your traffic.
- Invest as much in fast, routine rollback as in safe forward deploys. A slow rollback erases the benefit of catching problems early.
- Keep your deploy system aware of live infrastructure state, not a static host list, especially once autoscaling is involved.
- Self-service and safety aren't in tension if the guardrails are automated instead of manual. Build for both from the start.
