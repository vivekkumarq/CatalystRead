---
title: "Moving Pinterest's Fleet to Kubernetes"
slug: "pinterest-kubernetes-migration-platform-abstractions"
description: "How Pinterest migrated thousands of services onto Kubernetes and built internal platform abstractions so product teams didn't need to become infrastructure experts."
publishedAt: "2025-12-08"
updatedAt: "2026-09-16"
category: "Pinterest"
tags:
  - Engineering at Scale
  - Pinterest
  - Kubernetes
  - Infrastructure
---

For years, Pinterest's infrastructure grew on a mix of:

- **directly managed virtual machines**,
- **internally built deployment tooling**.

That worked. But every improvement to **scheduling**, **resource utilization** or **deployment workflow** had to be **built and maintained in-house**, instead of adopted from a wider ecosystem.

As the number of services and the traffic grew, Pinterest's infrastructure teams **migrated to Kubernetes**: a widely adopted, actively developed container orchestration platform.

They stopped investing in bespoke internal tooling for problems the **broader industry was already solving well**.

## Why move to what the industry had converged on?

By the time Pinterest committed, **Kubernetes** had become the **dominant standard** for container orchestration, with:

- an ecosystem of **tooling**,
- deep **operational knowledge**,
- a large **hiring pool**,

that a homegrown internal system could **never fully match**.

Betting on a widely adopted open standard meant Pinterest could benefit from improvements across the **whole Kubernetes community**:

- **scheduler** enhancements,
- **autoscaling** techniques,
- **security** patches,

instead of paying the full engineering cost of building equivalent capability internally.

It also made **hiring** much easier: engineers already understood the platform, instead of every new infrastructure hire learning Pinterest-specific tooling from scratch.

## Migrating without breaking a running platform

A migration this big (moving many existing services off legacy deployment tooling, onto a new orchestration model) **couldn't** happen as one cutover, without unacceptable risk to a platform serving live production traffic.

Pinterest's approach:

- **run services on both** the legacy infrastructure **and** Kubernetes, **in parallel**, during the transition,
- **migrate services incrementally**,
- build tooling to **validate** that each service behaved **equivalently** (the same latency profile, the same resource footprint, the same reliability), **before** committing its production traffic to the new platform.

**Parallel-run validation** is slower than a hard cutover. But it dramatically lowers the risk of a **migration-induced outage** in a service that matters to real users.

## Abstractions, so product teams don't need Kubernetes internals

Raw Kubernetes exposes a lot of complexity:

- pods,
- deployments,
- services,
- ingress rules,
- resource requests and limits.

Most product engineering teams at Pinterest **shouldn't need to understand all that deeply**, just to ship a service.

So a big part of the migration was building **internal platform abstractions** on top of Kubernetes:

- **simplified** deployment configurations,
- **sane resource defaults**,
- **self-service** tooling.

A product team could deploy and scale a service **without becoming a Kubernetes expert**.

```yaml
# what a product team writes (simplified, illustrative)
service: recommendation-api
replicas: 10
resources: standard-medium
# what the platform abstraction generates underneath:
# full Deployment, Service, HPA, resource requests/limits, etc.
```

**This pattern matters in large migrations.**

Adopting a **powerful, complex** platform is only **half** the win, if every team then has to absorb that complexity individually.

**The other half** is a **thin, well-designed abstraction layer**:

- it captures **sane defaults** and **internal conventions**,
- most engineers interact with a **much simpler** interface,
- the **platform team** owns, and evolves, the complexity underneath.

## What a mid-size team can borrow

Pinterest didn't "move to Kubernetes" as a slogan. It **wrapped** Kubernetes, so developers kept a **Pinterest-shaped interface** instead of raw YAML. **That's** the lesson.

Mid-size companies **dump Helm charts on product teams**, then spend a year on CrashLoopBackOff archaeology.

**Provide a paved path instead:**

- a **service spec** covering CPU, ports, secrets and probes,
- **compiled** into Kubernetes by a **platform team that owns upgrades**.

If you have **twenty services**, **one cluster** and a **golden Helm chart** may be the whole abstraction.

**Don't copy** a multi-cluster service mesh until you have a **multi-cluster problem**, and a team to run it.

## How Kubernetes migrations go wrong

**Load-bearing folklore.** A **cluster upgrade** changes ingress, CNI or kube-proxy behaviour, and takes a percentage of pins **offline**, because some annotation was **load-bearing folklore**.

**No network policies.** **Namespace-per-team without NetworkPolicy**, so a compromised batch job can talk to the metadata store.

**Lifted state.** **Stateful workloads** lifted from VMs, **without** a persistent-volume policy. Then a node drain **deletes a cache** that was actually a **unique index**.

Borrow **disruption budgets**, and **explicit classes of state**.

**Supply chain.** **Image supply chain** matters **more** on Kubernetes, because rebuilds are frequent. **Pin image digests.**

**Over-requesting.** **Cost**: requests versus actual usage. **Over-requesting** at Pinterest scale is how the cloud bill becomes the migration's **only** metric.

## What to take away

- Weigh the cost of maintaining bespoke internal infrastructure against adopting a widely supported industry standard, especially as your team and hiring needs grow.
- Migrate production services incrementally, with parallel-run validation, instead of one risky cutover, especially for anything customer-facing.
- Don't expose a powerful but complex platform directly to every team. Build an internal abstraction layer with sane defaults, so most engineers don't need to be experts in it.
- Treat the platform team's abstraction layer as a product in its own right, with its own usability bar for internal customers.
