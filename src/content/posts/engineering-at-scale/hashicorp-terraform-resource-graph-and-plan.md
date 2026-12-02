---
title: "Terraform's Plan: A Dependency Graph You Can Read Before You Break Production"
slug: "hashicorp-terraform-resource-graph-and-plan"
description: "How Terraform turned infrastructure changes into a directed graph of resources with an explicit plan step, so apply is not a surprise."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "HashiCorp"
tags:
  - Engineering at Scale
  - HashiCorp
  - Infrastructure as Code
  - Platform Engineering
sources:
  - title: "Resource Graph"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/terraform/internals/graph"
  - title: "Terraform Plan"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/terraform/cli/commands/plan"
---

Clicking around a cloud console doesn't scale past a handful of engineers.

But naive scripts that create resources in a fixed order fail in a more interesting way. They can't:

- tell you what they'll **destroy**,
- **converge** after a partial failure,
- express "this subnet must exist **before** this instance".

Terraform's core trick isn't its HCL syntax. It's:

- a **graph** of resources,
- plus a **plan** that walks that graph against the remote state, and prints the **difference** before anyone types `apply`.

## Desired state, not a shell script with extra steps

A Terraform configuration describes **objects**, and the **references** between them.

Those references become **edges**:

- an instance depends on a subnet,
- a DNS record depends on a load balancer's address.

Terraform builds a **directed acyclic graph**, walks it in dependency order, and can run independent parts in **parallel**.

**Providers** implement create, read, update and delete against cloud APIs. Terraform's core doesn't need to know what an AWS security group *is*. Only that it's a node, with attributes other nodes may refer to.

**State** is Terraform's memory of what it last believed it created.

- **Without state**, every run is a guessing game against a live account full of objects named by humans.
- **With state**, a plan is a **three-way diff**: the configuration, the state, and (when refreshed) reality.

That's why a plan can say **"this will be replaced"**, the sentence that saves a database.

It's also why a corrupted, or shared, state file is an outage class of its own.

## A plan is a social protocol

At companies that don't regret Terraform, the culture is:

- **No apply without a reviewed plan.**
- **No applying a plan that was generated against a different state.**

These exist because **local state on a laptop is a fork of production**:

- remote backends,
- **state locking**,
- CI that posts the plan on the pull request.

**Separate states per environment** (or workspaces) exist because one graph containing both staging and production is how a `-target` flag becomes folklore.

**Modules** are how graphs stay readable.

- They aren't a package manager for cloud resources.
- They're a **boundary**: a team can take a subgraph, version it, and avoid pasting forty resource blocks into every repo.

The graph still flattens at plan time.

**Cycles are rejected.** Cycles (A refers to B, which refers back to A) are rejected. The real world sometimes has them (a load balancer and an autoscaling group pointing at each other). Terraform wants an explicit `depends_on`, or a split, not a hang.

## How graphs and plans go wrong

**Applying a stale plan.** Applying a stale plan, after someone else has already applied.

**Unreviewable auto-approve.** Using `-auto-approve` in a pipeline that can't show the plan to a human.

**Lifecycle flags as decoration.** Using `create_before_destroy` and `prevent_destroy` as decoration, instead of as a deliberate response to a specific replacement.

Terraform **will** replace a resource whose immutable attribute changed. If that resource is a **stateful** node, you needed a migration protocol, not a nicer graph.

**Drift and console changes.** The graph is only as good as the provider's idea of **drift**.

An out-of-band console change looks like something Terraform should revert. Unless the team has been applying with targeted resources, and the rest of the graph is fiction.

Habits that help:

- **One state per blast radius.**
- **Lock it.**
- **Refresh in CI.**
- **Forbid production applies from engineers' laptops.**
- **`terraform import`** a resource someone created in a panic. It's cheaper than building a second cluster.

**Secrets in state are still secrets.** If you put a database password into a resource attribute, the plan output and the state snapshot are now **credential stores**.

Treat state like a backup of your infrastructure's identity, and keep secret payloads in a vault.

## What to take away

- Model infrastructure as a dependency graph, and refuse to apply until a plan makes replacements explicit.
- Store state remotely, with locking. A laptop copy is a divergent universe.
- Split state by blast radius, so a bad apply can't walk into an unrelated system.
- When a change replaces stateful infrastructure, design the migration outside the graph, instead of hoping the provider updates it in place.
