---
title: "Why GitHub Kept the Rails Monolith, and Drew Boundaries Inside It"
slug: "github-rails-monolith-modular-boundaries"
description: "GitHub's github/github Rails application grew for over a decade without a microservices rewrite, using internal modularity instead of a network split."
publishedAt: "2025-08-02"
updatedAt: "2026-09-16"
category: "GitHub"
tags:
  - Engineering at Scale
  - GitHub
  - Ruby on Rails
  - Monolith
  - Software Architecture
sources:
  - title: "GitHub Engineering Blog"
    publisher: "GitHub"
    url: "https://github.blog/engineering"
---

By the mid-2010s, GitHub's main Rails application (known internally as `github/github`) had been growing for years, collecting features, teams and contributors the way any successful product does.

The industry's standard advice for a monolith that size was to **break it into microservices**: separate deployables, separate databases, services talking over the network.

GitHub largely **didn't**, at least not as a wholesale rewrite.

- It kept the Rails application as the main home for the product.
- It invested in making the **monolith itself more modular**.
- It carved out only the pieces with a genuinely strong reason to be separate services: Git hosting infrastructure, authentication, and webhook processing, among others.

## The case against a rewrite

A full microservices rewrite of a mature, revenue-critical product has real costs that are easy to underestimate:

- **You freeze feature work** on the old system for years while you rebuild.
- **You swap simple failures for distributed ones.** A single process's simpler failure modes are replaced with partial failures, network latency and eventual consistency.
- **You multiply operational surface area**: more services to deploy, monitor and keep available.

For a company whose product depends on that same reliability, betting years of engineering on a rewrite is a bet against the customers who need features and fixes in the meantime.

GitHub's experience with the services it *did* split out (like the routing and storage layer that became **DGit**, later **Spokes**) showed that service boundaries make sense where there's a **real, independent scaling or reliability need**. Not just because a component "feels" like it should be separate.

## Modularity without new network calls

Instead of a network boundary, GitHub invested in **enforcing boundaries inside one Rails codebase**:

- **A domain-oriented directory structure.** Code is organized by business domain, not only by Rails convention (models, views, controllers), so a feature's logic lives together.
- **Load-order and dependency tooling.** It catches code reaching across a boundary it shouldn't, turning implicit conventions into something close to a compiler-checked rule.
- **Feature flags as a first-class mechanism.** The team can ship code dark, roll it out gradually, and switch it off instantly without a deploy. That covers much of what people expect a service boundary to buy them.

You get most of what a service boundary is supposed to provide (isolated ownership, and being able to reason about one part without loading the whole system into your head), **without paying for a distributed system** before you actually need one.

## Where GitHub did split services

The approach was pragmatic, not dogmatic.

- **Git storage** (the actual repository storage and retrieval layer) moved into dedicated infrastructure (Spokes/DGit). Replicating and serving Git data at GitHub's scale is a genuinely different problem, with different scaling and reliability needs, from rendering a pull request page.
- **High-volume, latency-sensitive paths**, like webhook delivery and Git protocol handling, also got their own services over time.

GitHub's dividing line was whether a component had **scaling needs, failure-isolation needs, or an ownership story** that a module in the monolith couldn't satisfy. Not a general belief that services are inherently better architecture.

## What broke as they scaled

**Not modularizing breaks things.** Without modularization, you get circular dependencies, hour-long CI runs, and "who owns this model?"

**Naive microservices break things too.** You end up with network ACLs for what used to be a simple ActiveRecord call.

GitHub *did* extract some services (file storage, and notifications at times) when the scaling profile was genuinely different. But it invested heavily in boundaries, Zeitwerk loading, and ownership **inside one deploy**, using Packwerk-style tools.

**CI and deploy times still grow** with a monolith. The platform work is test splitting, profiling and caching. Shopify and GitHub have both written about this.

A modular monolith that nobody enforces (with `ignore` sprinkled all over the boundary tool) is just a monolith with extra YAML.

Scientist-style refactoring experiments, and Vitess for sharding, are how they changed internals **without a rewrite**.

## The same idea for a smaller team

- Folders with **public APIs**.
- Tests that **fail** on illegal cross-imports.
- **One deploy.**
- Extract a service only when it needs a different language, a different service level, or a different scale.
- Keep a written list of allowed exceptions.

Don't copy GitHub's monolith *size*. Copy its refusal to split things up for fashion.

## What to take away

- Don't treat "break it into microservices" as the default cure for monolith growing pains. A monolith with enforced internal module boundaries solves the same organizational problem, for a fraction of the operational cost.
- Save service extraction for components with a genuinely distinct scaling, reliability or ownership profile, not just because a directory feels big.
- Invest in tooling that makes boundary violations visible or impossible (dependency linting, load-order enforcement), instead of relying on engineers remembering conventions.
- Use feature flags to get some of what teams reach for services to get: independent rollout, dark launches, and instant rollback.
- Ask the monolith-versus-service question per component, not once for the whole system. The right architecture is rarely uniform across a large product.
