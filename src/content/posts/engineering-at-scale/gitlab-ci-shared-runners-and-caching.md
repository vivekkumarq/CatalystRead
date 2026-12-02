---
title: "GitLab Shared Runners: Fair CI Capacity, and the Cache That Lies"
slug: "gitlab-ci-shared-runners-and-caching"
description: "How GitLab.com scaled CI with shared runners, isolation, and caching, and why a cache hit that skips a compile can still ship the wrong artifact."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "GitLab"
tags:
  - Engineering at Scale
  - GitLab
  - CI/CD
  - Developer Experience
sources:
  - title: "GitLab Runner"
    publisher: "GitLab"
    url: "https://docs.gitlab.com/runner/"
  - title: "Caching in GitLab CI/CD"
    publisher: "GitLab"
    url: "https://docs.gitlab.com/ci/caching/"
---

Self-hosted CI is a fleet of snowflake build machines, until someone turns it into a **product**.

GitLab's **shared runners** on GitLab.com had to:

- accept **untrusted jobs** from the public internet,
- **isolate** them,
- still finish in a time developers would put up with.

That's much harder than "install Docker on a VM, and share a cache disk".

The interesting architecture combines three things:

1. an **autoscaled fleet** of runners,
2. an **executor** model (often Docker or Kubernetes),
3. a **cache** that's explicitly *not* an artifact store.

## Untrusted jobs on a shared fleet

A shared runner can't trust the job. It needs:

- a **fresh environment**,
- a **timeout**,
- a **network policy**,
- a way to stop a crypto-miner that looked like a compile.

GitLab Runner's machine autoscaling and Kubernetes executor exist so capacity **follows the queue**, instead of a fixed pool that's idle at weekends and saturated on Monday.

**Tags** pin jobs to classes of runner: Linux, Windows, GPU, privileged.

**Privileged is the trap.** Shared runners that offer `privileged: true` for "Docker-in-Docker" are offering a way out of the sandbox.

GitLab.com's public runners have spent years tightening this. One customer's CI is another customer's noisy neighbour, and potentially another customer's breakout risk.

**Fairness is a scheduling problem dressed up as a product.** One project that fans out hundreds of jobs can starve everyone else, unless there are concurrency limits per project, per user and per runner tag.

Shared CI without quotas becomes a tragedy of the commons, with a progress bar.

## Cache is a hint. Artifacts are the contract.

GitLab CI separates **cache** from **artifacts**, because they fail differently.

**Cache is best-effort.** A key (often a checksum of your lockfiles) maps to a tarball in object storage.

- A **miss** means you rebuild.
- A **hit** means you might get to skip work.

**Artifacts are the contract.** They're the files you *intended* to keep, and pass to the next stage, or to a person.

Treating a `node_modules` cache as the thing you deploy is how you ship a dependency tree that belonged to another branch, when keys collide, or when a job writes cache from a dirty workspace.

**Distributed caches** on S3-compatible storage are how shared runners on short-lived VMs still get cache hits.

- A **local Docker layer cache** on a sticky host is faster. It's also how you leak credentials between projects, if isolation is wrong.
- **Pull-through caches** and **dependency proxies** stop thousands of jobs hammering npm and Docker Hub until your whole platform gets rate-limited.

## How shared CI goes wrong

**An incomplete cache key.** The key doesn't include the compiler version, or the base image's digest. A runner image rollout "does nothing", while the binaries quietly change.

**Caches that never get pushed.** Jobs that pull cache but never push it, because the job failed after the build but before the cache upload. Every pipeline runs cold.

The fix:

- define a cache policy (pull-push, or push only on the default branch),
- make keys complete,
- never use cache as the promotion path.

**Docker-in-Docker with a shared socket.** Docker-in-Docker on shared runners, with a shared `/var/run/docker.sock`, isn't isolation. If you must build images, use a user namespace, Kaniko, BuildKit in a dedicated executor, or a separate trusted runner pool.

**Secrets in logs.** Logs that print secrets via `set -x` in bash turn CI into a credential scanner for attackers. Masked variables only help if you never encode the secrets.

**Cold starts longer than the job.** Autoscaling to zero is great, until the cold start takes longer than the job. Keep a warm pool for the default image.

**One runner pool for everything.** If you run GitLab internally, don't give every group the same untagged shared runner with sudo. **Tags and protected runners** for protected branches exist, so a merge request from a fork can't use the production deploy token.

## What to take away

- Treat public or multi-tenant CI as untrusted compute. Isolate, set quotas and set timeouts before optimizing compile speed.
- Keep cache keys honest, and never promote cache tarballs as release artifacts.
- Put dependency caches in object storage, so short-lived runners still get hits.
- Separate privileged or deploy-capable runners from the general pool, and gate them on protected branches.
