---
title: "The Twelve-Factor App, Revisited for Containers and Managed Data Stores"
slug: "the-twelve-factor-app-revisited"
description: "Which of Heroku's 2011 factors still prevent outages, which ones aged (local disk, log sockets), and how to apply them without cargo-culting config vars."
publishedAt: "2026-09-10"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Architecture
  - DevOps
  - Cloud
sources:
  - title: "The Twelve-Factor App"
    author: "Adam Wiggins"
    publisher: "Heroku, 2011"
    url: "https://12factor.net/"
---

The **Twelve-Factor App** was a set of rules for building web apps, written as a reaction to apps that:

- stored session files on one server's disk,
- had passwords baked into git,
- needed a release engineer just to start up.

Most of the twelve factors still map neatly onto Kubernetes and Cloud Run. A few need translating, because the platform underneath the app has changed.

## The factors that still earn their keep

**Codebase, dependencies, config and backing services.**

- One repo per deployable thing (or a monorepo with clearly defined deployables).
- Dependencies declared explicitly.
- Config kept in the environment, or in a secret store.
- Databases treated as **attached resources** you can swap out.

Teams that still bake a JDBC password into an image layer aren't "beyond twelve-factor". They're stuck before 2011.

**Build, release, run.** Build an immutable image tagged with the git commit, apply config at release time, and never let running processes change themselves. That's why "`kubectl exec` in and edit a file" is an incident, not a workflow.

**Disposability and concurrency.** Processes should survive crashes, start fast, and scale by running more copies. Virtual threads and async runtimes didn't cancel this out. They made it cheaper to do more work at once *inside* one process, which is a different thing from the number of replicas.

**Logs as event streams.** Write logs to stdout, and let the platform ship them to a collector. Don't run your own log-rotation sidecar unless you *are* the platform.

## What to update rather than follow literally

**Attached storage.** Factor 6, "processes are stateless", never meant "no Redis". It meant: don't keep lasting user data on a temporary local disk. Object storage and databases are backing services. Local disk is for caching and scratch space.

**Admin processes.** In 2011, that meant running a one-off `manage.py` from a laptop against production. Today, it should be a job running in the cluster, with the same image and network rules as the app, or a carefully controlled console. The spirit is the same: use the same artifact, not a one-off script with extra credentials.

**Port binding.** Still right for containers. Service meshes and sidecars complicate "the process listens on `$PORT`", but they don't replace it. They wrap it.

Use twelve-factor as a **review checklist** for a new service. Then write down the places where you deliberately break the rules, like sticky WebSocket connections or a GPU that can't be treated as interchangeable. Deviations with a name age better than unexplained special cases.

## An example

A billing API:

- keeps `DATABASE_URL` and `STRIPE_KEY` in a secret manager, injected as environment variables when the process starts,
- runs the image `billing:gitsha`,
- writes JSON logs to stdout,
- scales with a Horizontal Pod Autoscaler adding replicas,
- stores session state in Redis, not `/tmp`,
- runs database migrations as a Kubernetes Job, using the same image with a different command, not from a laptop.

Two good review questions for any new service:

1. Can we switch the database URL without rebuilding?
2. Can we kill a pod in the middle of a request without corrupting a file on disk?

If both answers are yes, twelve-factor has done its job.

## Common mistakes

- **200 config keys in environment variables** become unreadable. People bake some into the image "just as defaults", and then can't tell which layer won.
- **Shared NFS as a "backing service"** that's really a single point of failure.
- **Logging libraries writing to both files and stdout**, which duplicates logs and rotates them badly.
- **Sticky sessions** holding shopping carts in memory, which makes "disposable processes" a lie.
- **Dev/prod mismatch**, when developers run SQLite but production runs Postgres, which handles nulls differently.
- **`kubectl cp`-ing a patched JAR onto a live pod.** That's an undisclosed release.
- **Logs written to a local file** inside a container that then dies.
- **Config compiled into the code.**
- **Dev/prod parity that exists only on a slide**, while production runs a sidecar nobody runs locally.

The root mistake is treating the factors as nostalgia. Stream your logs, inject your config, and make parity a script, not a poster.

## When twelve-factor is the wrong tool

- A GPU training job with a 40 GB checkpoint on local SSD isn't a twelve-factor web process. Save checkpoints to object storage on a schedule.
- Desktop apps, firmware and notebooks need different rules.
- "Stateless" doesn't mean "no cache". A local LRU cache is fine.
- A dbt data warehouse project, whose "process" is a batch graph, isn't what it was written for.
- A stateful data store that you run yourself isn't twelve-factor.
- Don't stretch "stateless" into "we have no backups".

Use the checklist for network services you scale by adding replicas, and keep the parts that still prevent one-off snowflakes.

## Checklist

- No secrets in the image. Backing services can be swapped by changing config.
- The same SHA-tagged artifact runs in every environment.
- Processes survive crashes. Local disk is a cache, not the system of record.
- Deliberate deviations (sticky sockets, GPUs) are named, not hidden.
