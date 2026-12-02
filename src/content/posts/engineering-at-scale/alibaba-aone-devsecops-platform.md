---
title: "Aone: Alibaba's Internal DevSecOps Platform When Every Team Would Otherwise Invent Jenkins"
slug: "alibaba-aone-devsecops-platform"
description: "How Alibaba's Aone platform centralized build, change, and security gates so thousands of applications could ship without each business unit owning a unique CI snowflake."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Alibaba"
tags:
  - Engineering at Scale
  - Alibaba
  - DevOps
  - Platform Engineering
sources:
  - title: "Alibaba Cloud DevOps"
    publisher: "Alibaba Cloud"
    url: "https://www.alibabacloud.com/product/yunxiao"
  - title: "Alibaba Engineering"
    publisher: "Alibaba"
    url: "https://developer.aliyun.com"
---

A company with thousands of applications will end up with thousands of build scripts, unless someone offers a better default.

**Aone** (and its public-cloud relative, Yunxiao) is Alibaba's internal platform for that. It treats these as one product, used by business units that would never otherwise agree on tools:

- application metadata,
- pipelines,
- environments,
- change tickets,
- security scanning.

The insight isn't any particular YAML schema. It's that, at Alibaba's scale, delivering software is as much a **compliance and coordination** problem as a compile problem.

## The application is the unit, not the Git repo

Platforms like Aone treat each app as a **registered entity**, with:

- owners,
- dependency information,
- deploy targets,
- a change process.

That registry is how you answer "what's running in production?" without a wiki.

Pipelines hook into that metadata. A build knows the language stack, the artifact repository, and which approval production needs.

Security scanners (for dependencies, secrets and source code) become real **gates**, because they sit on the *only* path to production. Not because every team happened to install the same linter.

At this size, change management includes deploy windows, batching and rollback templates. Aone is where those policies can be enforced without a person reading every email.

The risk is that a feature-complete platform becomes the bottleneck. The alternative is shadow CI that skips the scanners. **The platform has to be faster than the bypass.**

## Supply chain and inner source

Internal package registries, base images and signed artifacts belong on the same platform. Otherwise "we scanned it" might just mean someone's laptop.

At Alibaba's scale, across Java and other ecosystems, dependency confusion and outdated internal packages are a constant incident. Part of Aone's job is making the approved path the easy path:

- golden images,
- a list of allowed base layers,
- a ticket when you need an exception.

Multi-region deploys and canaries are platform features too, so every team doesn't write its own 1% rollout. The traffic-shifting details may live in the service mesh or Tengine layer. The change record should still live in Aone.

## How a mandatory DevSecOps platform goes wrong

**The platform becomes the bottleneck at the worst moment.** Pipelines queue on a central cluster as Double 11 approaches, and teams start running unsigned binaries from their desktops. The fix: plan capacity for the platform as a production system itself, and keep an emergency path that's still audited.

**Gates that take 40 minutes for a one-line config change.** People will split their apps into tiny repos to dodge the platform, which is worse. Offer fast-path pipelines for low-risk changes, with the same identity and logging.

**A security scanner with a 90% false-positive rate.** Developers learn to click "waive". Tune it, or you have security theatre.

**A stale application registry.** If owners have left, an alert never reaches a person. Sync the registry with HR and on-call data.

If you build your own Aone, integrate with the real runtime (Kubernetes, ECS, or internal equivalents), instead of stopping at "build succeeded". A green build of an artifact that never deploys is a report, not DevOps.

Measure time-to-production and the **bypass rate**. The bypass rate is the real adoption metric.

## What to take away

- Register applications as first-class objects, with owners and deploy targets, then hang CI off that registry.
- Put security gates on the approved path, and make that path faster than deploying from a laptop.
- Offer a fast, still-audited pipeline for low-risk changes, so people don't fragment their repos.
- Treat the DevOps platform as production: capacity planning, service levels, and a measured bypass rate.
