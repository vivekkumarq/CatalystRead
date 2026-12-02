---
title: "Nomad: A Scheduler That Treats Bin Packing as the Product"
slug: "hashicorp-nomad-scheduler"
description: "How HashiCorp Nomad scheduled jobs across a fleet with evaluations, allocations, and bin packing, without requiring a control plane that looks like a second operating system."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "HashiCorp"
tags:
  - Engineering at Scale
  - HashiCorp
  - Scheduling
  - Distributed Systems
sources:
  - title: "Nomad Scheduling"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/nomad/docs/concepts/scheduling/scheduling"
  - title: "Nomad Architecture"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/nomad/docs/concepts/architecture"
---

Cluster schedulers exist because "SSH plus a process manager" doesn't survive a few hundred machines.

**Kubernetes** won most of the mindshare by becoming a whole **platform**.

**Nomad**'s argument was narrower and, for a lot of HashiCorp shops, more honest:

- You **already have** Consul and Vault.
- You need something that **places** jobs, **restarts** them, and **packs** them onto machines.
- You may need to run **VMs, containers and Java jars on the same fleet**, without writing a custom resource definition for each.

## Jobs, evaluations, allocations

**A job** is a desired count of **tasks**, grouped into **task groups**, with:

- **constraints** (this kernel, this class of disk),
- **resources** (CPU, memory).

When a job is submitted, or a node dies, the servers create an **evaluation**.

The scheduler's job is to produce **allocations**: bindings of a task group to a specific client node.

- **Servers**, like Consul's, use **Raft**.
- **Clients** are agents that run allocations, and report a **fingerprint** of their resources.

**There are three kinds of scheduler:**

- A **service** scheduler keeps a count of tasks healthy.
- A **batch** scheduler runs work to completion.
- A **system** scheduler places one copy on **every** eligible node. That's how you spread log shippers, without inventing DaemonSets in a second vocabulary.

**Bin packing versus spread is a policy, not a moral stance.**

- **Packing** raises utilization, and raises blast radius.
- **Spreading** lowers noisy-neighbour risk, and wastes slots.

## Feasibility, ranking and preemption

Nomad's placement loop is closer to a compiler than a chatbot:

1. **Filter** out infeasible nodes (wrong attributes, not enough memory).
2. **Rank** the rest (bin-packing scores, affinities, anti-affinities).
3. **Pick** one.

**Preemption** exists because a cluster that never evicts low-priority batch work will refuse to schedule production services at 3 a.m., for lack of a contiguous chunk of memory. That's a product decision, encoded as **priority classes**.

**Drivers** (Docker, exec, QEMU, Java) stop the scheduler from dictating one packaging religion. That's why Nomad showed up in shops that hadn't finished a container migration, and in shops that needed both.

The cost: "the cluster" is a **thinner abstraction**.

- Networking and service identity are often **Consul**'s problem.
- Secrets are **Vault**'s problem.
- Nomad is the **placement engine**.

Teams that wanted one YAML object meaning "service" sometimes found that honesty refreshing, and sometimes found it incomplete.

## How a "simple" scheduler goes wrong

**Jobs that can never fit.** A job asks for more memory than any node has. It stays **pending forever**, while dashboards show idle CPU. Operators add more nodes of the same size. The job still doesn't fit.

The fix: fingerprint real resources, set realistic maxima, and **alert on blocked evaluations**, not just on failed allocations.

**Ignoring spread.** Ignoring spread, until one packed host's kernel panic takes **every replica** of a stateful service with it. Service jobs without spread constraints will happily stack.

**Skipping drain.** Client **drain** is how you do maintenance. Killing a node without draining is how you teach the scheduler about deaths the noisy way.

**No garbage collection.** Garbage-collect finished allocations. Otherwise the API and UI fill with history until "what's running?" becomes archaeology.

**Stale Consul registrations.** If Nomad registers services in Consul, a stale allocation that never deregisters becomes Consul's problem, and then your users'. Treat stop and deregister as **one story**.

**Placing in the wrong region.** Multi-region Nomad, without thinking about where the job spec lives, will place work in a region you didn't mean.

**No namespaces or ACLs.** Namespaces and ACLs aren't optional once two teams share a cluster. The scheduler will pack their jobs onto the same disk either way.

## What to take away

- Model placement as evaluation plus allocation, and alert when an evaluation can't place, not only when tasks crash.
- Offer more than one scheduling policy (service, batch, system), instead of stretching one replica controller to cover batch work.
- Make bin packing a default you can override with spread, when losing one host would take out every copy.
- Keep the scheduler thin if other systems already handle discovery and secrets. Don't rebuild them inside job-spec comments.
