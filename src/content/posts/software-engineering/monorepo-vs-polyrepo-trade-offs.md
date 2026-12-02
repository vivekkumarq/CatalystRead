---
title: "Monorepo vs. Polyrepo: The Trade-offs That Actually Matter"
slug: "monorepo-vs-polyrepo-trade-offs"
description: "Monorepos and polyrepos both work at scale. The real decision is which trade-offs your organization is already equipped to absorb."
publishedAt: "2026-02-16"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Software Architecture
  - DevOps
  - Engineering Practices
---

The monorepo-versus-polyrepo debate is often argued as if one were simply correct. People point to one painful multi-repo migration, or one famous single-repo giant.

Both approaches work at scale. Some of the largest engineering organizations run one enormous monorepo, and plenty of others run thousands of separate repos. That's a strong sign the choice is about which trade-offs your organization is better able to absorb, not which one is "right".

- **Monorepo:** all your projects in one repository.
- **Polyrepo:** each project in its own repository.

## What a monorepo gives you

**Atomic changes across projects** are the headline benefit. When a shared library's API changes, the same commit updates every caller, checked by one CI run. There's never a window where some callers are stuck on an incompatible version they haven't updated yet.

```text
One commit:
  libs/auth/token.ts          (breaking change)
  services/api/handler.ts     (updated call site)
  services/worker/consume.ts  (updated call site)
  -> single CI run verifies all three together, or the commit doesn't merge
```

It also makes code **easy to find**: one clone, one search, no guessing which of forty repos holds the utility you need.

And it **simplifies dependencies**. There's exactly one version of each shared library in use at any time, not a grid of versions slowly drifting apart across repos.

## What a monorepo costs

The atomic-change benefit is also where the pain concentrates.

- **Tooling has to scale** to the whole repo. Past a certain size, incremental build systems like Bazel, Nx or Turborepo become essentially mandatory. A plain "install everything and run every test" pipeline across millions of lines isn't a workable CI.
- **Access control gets harder.** Either everyone can read the whole codebase, or you layer a path-based permission system on top. Neither is free.

## What a polyrepo gives you

The real advantage is **independent release schedules**, not "organization" in the abstract.

- A team can version, release and roll back its service without coordinating with anyone else's release schedule.
- One repo's CI doesn't slow down because an unrelated repo's tests are broken.
- **Ownership boundaries are enforced by the structure** itself. Access control per repo is the default, not an add-on.

## What a polyrepo costs

**Changes across many projects become projects of their own.** Updating a shared library used by twelve services means twelve PRs and twelve reviews.

And there's a real window where some services are on the old version and some are on the new. For a backward-compatible change, that's fine. For a breaking change, it's weeks of coordination.

**Dependency drift** is the ongoing tax. Without a deliberate process, services quietly drift onto different library versions, until an upgrade becomes a multi-sprint project in itself.

## Making the decision

| Signal | Leans toward |
| ------ | ------------- |
| Shared libraries change often, many consumers | Monorepo |
| Teams need independent release cadence, minimal coordination | Polyrepo |
| Org has, or will invest in, build tooling maturity | Monorepo |
| Strict per-team access boundaries are a hard requirement | Polyrepo |
| Small number of teams, high cross-team collaboration | Monorepo |
| Many autonomous teams, low cross-team coupling | Polyrepo |

Neither choice is permanent in principle. In practice, though, migrating between them is expensive. So be honest about which trade-offs your organization already struggles with.

A monorepo doesn't fix a coordination problem, and a polyrepo doesn't fix a discoverability problem. Each just moves where the cost shows up.

## Examples

- **Monorepo:** one CI graph, atomic PRs that change a library and an app together, and Bazel or Nx running only the tests affected by a change. Choose it when APIs change together.
- **Polyrepo:** team autonomy, separate versioning, and sharing code through published packages. Choose it when a library is truly published with a stability promise.
- **Hybrid:** a monorepo for the product, plus a separate repo for the public SDK.

## Common mistakes

- **A monorepo without selective testing**, so every commit builds the whole world for 40 minutes.
- **A polyrepo full of copy-paste**, with 12 versions of the same utility.
- **Access control fights** in a monorepo.
- **Tag soup** in a polyrepo.
- **Tooling religion.**
- **Pretending git submodules are a painless third option.**
- **Splitting into polyrepos and losing atomic API changes**, so teams pin stale clients.

The root mistake is picking a repo layout without the tooling it needs. A monorepo needs selective CI. A polyrepo needs versioning discipline.

## When neither choice is the point

- A single service is just one repo.
- Don't put unrelated companies in one monorepo.
- Don't split a four-package app into many repos just to look distributed.
- If your Git host can't restrict access within a monorepo, that's a real constraint.
- A multi-language monorepo without a proper build system will struggle.
- Avoid "one repo per microservice" plus an unpublished shared library that everyone copies.
- Neither layout fixes a lack of ownership. Don't create a monorepo to force teams to be friends.

Choose based on how often your code changes together, and how much you'll invest in CI. And before committing, write down the symptom users would see if it goes wrong and how you'd undo it.
