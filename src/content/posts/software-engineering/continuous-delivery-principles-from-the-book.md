---
title: "Continuous Delivery Principles That Still Apply When the Pipeline Is YAML"
slug: "continuous-delivery-principles-from-the-book"
description: "Humble and Farley's core ideas (trunk-based work, stop-the-line, deploy the same artifact) translated into GitHub Actions and Kubernetes without the theater."
publishedAt: "2026-09-11"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Continuous Delivery
  - CI/CD
  - Quality
sources:
  - title: "Continuous Delivery"
    author: "Jez Humble and David Farley"
    publisher: "Addison-Wesley, 2010"
    url: "https://continuousdelivery.com/"
---

The book *Continuous Delivery* (Jez Humble and David Farley, 2010) is older than Kubernetes, and it still explains why most slow organizations are slow.

The path from a commit to production is a pile of one-off, hand-made steps ("snowflakes"). So people batch their work up until Friday, then fear the release.

Writing your pipeline in GitHub Actions YAML didn't fix that automatically. You can encode a three-day approval chain in YAML just as easily as a fast pipeline.

## The artifact is what gets promoted

**Build once.** Then promote that exact same container image or JAR through test, staging and production.

Rebuilding from the same commit "to be safe" is how you ship a dependency that happened to resolve to a different version at 4 p.m.

So:

1. Sign the artifact.
2. Record its digest (a unique fingerprint) in the deploy.
3. Make production's `image:` point at that exact digest.

## Keep trunk releasable

Long-lived feature branches, with a chaotic merge every Thursday, are the opposite of the book's approach. Its default is **trunk-based**: everyone works on main, and main can be released at any time.

Feature flags, branch by abstraction and dark launches all exist so that main always stays green.

If CI on main goes red for an afternoon, the right response is to **stop merging and fix it**. Humble and Farley call this "stop the line". Opening a new branch so you can keep coding is the wrong response.

## Tests that gate, not tests that decorate

A pipeline that runs 40 minutes of flaky Selenium tests *after* the app is already running on production-like servers is a news ticker, not a gate.

A better split:

- **Fast unit tests** on every commit.
- **A smaller contract or API test suite.**
- **A smoke test** against the built artifact, in a short-lived environment.

End-to-end tests that need a full customer dataset should run on a schedule, plus once before promoting to production, unless you've invested in making them fast and self-contained.

## Deploys should be boring

If deploying to production needs a Zoom call, your pipeline isn't finished. List every manual step that only happens in production, then automate it or delete it.

The **change failure rate** (one of the DORA metrics) tells you whether "boring" really means safe, or just means nobody is watching.

Read the book for its economics of batch size, not for its CruiseControl screenshots. The economics haven't expired: smaller changes, the same artifact everywhere, automated proof, and a culture that treats a red trunk as a fire.

## A promotion path that matches the book

1. Commit on main.
2. CI builds an image, say `@sha256:abc`.
3. Contract tests run against that digest, in a short-lived namespace.
4. Staging deploys *the same digest*.
5. Production deploys *the same digest*.

Configuration (environment variables, flags, secrets) is what changes between environments. It shouldn't need a second build. If staging was rebuilt from the Dockerfile at noon, you didn't test production's actual bits.

**Feature flags** keep trunk releasable when a feature isn't ready. The flag stays off in production until your change failure budget says otherwise.

A **dark launch** (the code is deployed, but no traffic reaches it) is still a production deploy. Count it as one in your DORA deployment frequency.

## Common mistakes

- **Different artifacts per environment.** A `Dockerfile.dev` and a `Dockerfile.prod` that install different packages. The bug you fixed in staging's extra debugging layer isn't in production.
- **Manual "bake" jobs.** A person clicks "build production" with extra arguments. That's a snowflake. Write the arguments into the pipeline, or delete them.
- **A red trunk treated as normal.** If people merge around a failing integration job, you have no "stop the line". Block the merge queue until it's green, or your lead time metric will hide a week of broken main.
- **End-to-end tests as the only gate.** Forty minutes of Selenium after the image is tagged means people skip the pipeline, or merge at 5 p.m. hoping it passes overnight. Split it: fast tests on every commit, and expensive tests on the candidate artifact on a schedule and before production.
- **Skipping tests on main** so the pipeline shows green, while deploys are batched for Friday. Quoting the book while trunk is unstable misses the point. CD isn't a tool. It's being always releasable.

## When not to copy trunk-based blindly

- **Regulated builds** that must happen in an air-gapped room still need *one* artifact and a promotion record. The room is a build identity, not an excuse for five unsigned copies.
- **Mobile app store review** adds lead time you can't YAML away. Still build once, and promote that same IPA, rather than rebuilding after each store rejection.
- **Long-lived release branches** for old major versions (supporting 2.x while 3.x lives on trunk) are a product choice. Don't pretend that's continuous delivery for 2.x, unless 2.x also has automated proof and boring deploys.

## When CD doesn't fit

- If you can't test it, you can't continuously deliver it.
- It's a poor fit for hardware shipped in trucks without two-person controls.
- Don't automate deploys you can't roll back. If undoing a release means rewriting data, you don't have a rollback. You have a project.

Use CD when your product can ship in small, reversible steps.

## Checklist

- Production's `image:` is a digest that was already seen in staging.
- Merging to main is blocked by the fast test suite, and a red main stops other merges.
- The list of manual production steps exists, and keeps shrinking.
- Unfinished work on trunk is hidden behind flags, not branches.
