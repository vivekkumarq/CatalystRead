---
title: "GitLab Feature Flags: Progressive Rollout Without a Second Deploy Train"
slug: "gitlab-feature-flags-and-progressive-rollout"
description: "How GitLab built feature flags on an Unleash-compatible model so code can ship dark and roll out by percentage, actor, or environment."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "GitLab"
tags:
  - Engineering at Scale
  - GitLab
  - Feature Flags
  - Continuous Delivery
sources:
  - title: "GitLab Feature Flags"
    publisher: "GitLab"
    url: "https://docs.gitlab.com/operations/feature_flags/"
  - title: "Unleash"
    publisher: "Unleash"
    url: "https://docs.getunleash.io"
---

**A deploy is a terrible feature toggle.**

It ties "the code is on the machines" to "everyone should see the new checkout flow". And rolling back means another deploy, which might not be fast enough.

GitLab's **feature flag** product is used both as a GitLab.com capability, and as the same pattern inside the GitLab application itself. It treats flags as **data evaluated at runtime**, with strategies for:

- percentage rollouts,
- lists of specific users,
- environments.

The implementation is **compatible with Unleash's APIs**. That mattered more than branding: SDKs already existed, so GitLab didn't need a new client dialect for every language in a polyglot estate.

## Flags as a release primitive

The useful model:

- **Merging to main is allowed**, because the dangerous path is dark.
- A **flag strategy** then chooses who sees it: 5% of sessions, one staff member, a single customer tenant.
- **Environments** stop staging from accidentally sharing production's toggle state.

GitLab ties flags to a **project**, so the permission model matches the repository.

That's a quieter insight than the SDK. A flag nobody can find, in the product that shipped it, will live forever.

**Where evaluation happens matters.** Flags can be evaluated **in-process**, from a relayed snapshot of the flag definitions, or by calling a **service**.

The trade-off is the same as for every config system:

- If every request asks a **remote** flag API, the flag service is on your latency path, and a timeout becomes a default.
- SDKs that **poll and cache**, with a last-known-good file, are how you survive the flag service taking a nap.

**Defaults must be explicit**: fail closed for a billing change, fail open for a cosmetic experiment.

## Progressive delivery isn't just percentages

**A percentage rollout without sticky assignment flickers.** The same user must keep seeing the same variant. Otherwise you can't debug, and you can't measure.

**Actor IDs** (a user ID, a project ID, a hashed session) pin each person to a bucket.

GitLab's strategies include user lists and application-specific actors, because "5% of requests" on an API isn't the same as "5% of customers".

**Cleanup is the unglamorous half.**

- Flags left in code after a 100% rollout become a second configuration language, with dead branches that still compile.
- GitLab the product can list stale flags. GitLab the engineering organization still has to delete them.

**A flag that gates a database migration is especially sharp.** The old code path must keep working until the new schema is everywhere. Then the flag must die, or you'll run two worlds forever.

## How runtime flags go wrong

**An outage amplifier.** A flag check inside a hot inner loop that makes a network call, plus a default that *enables* a write path whenever the SDK can't reach the API. You've built an outage amplifier.

The fix: in-memory snapshots, short poll intervals, and a documented default for every flag.

**Flags used as permissions.** Using flags as a permission system ("only enterprise sees this") without auditing them like authorization. If a flag is only evaluated **client-side**, a user can flip it in their browser. Evaluate security-relevant flags **on the server**.

**Hashing on the wrong thing.** A percentage rollout that puts your **largest tenant** in the first 5%, because the hash was on request ID instead of account ID. Hash the actor you actually care about.

**Flags racing migrations.** Expanding a column behind a flag still needs a backward-compatible schema first.

**Environment names that don't match.** If flags are attached to GitLab environments, but you deploy with a tool that doesn't set the environment name, every flag is "off" in production, and "on" in the dashboard you were looking at.

**No record of the flag version.** Log the flag-snapshot version in your request logs, so an incident review can say which variant actually ran.

## What to take away

- Ship dark, and roll out by sticky actor. Don't hope a deploy equals a release.
- Cache flag definitions in the process. Never make the flag API a per-request dependency.
- Evaluate authorization-sensitive flags on the server, not only in a browser SDK.
- Delete flags at 100% with the same urgency you added them, especially when they gate a schema change.
