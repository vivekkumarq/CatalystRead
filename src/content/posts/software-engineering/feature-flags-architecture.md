---
title: "Feature Flags Architecture: Beyond the Boolean Toggle"
slug: "feature-flags-architecture"
description: "Release flags, experiment flags, and ops flags need different lifecycles. A flag system without a removal process always accumulates debt."
publishedAt: "2026-01-19"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Software Architecture
  - DevOps
  - Engineering Practices
---

A feature flag that's just an `if (flagEnabled) { ... }` scattered through a codebase works for a demo. Within a quarter, it becomes a liability:

- old flags that nobody removes,
- flag checks that behave differently in different services,
- no record of which users are getting which version.

Flag systems that stay healthy at scale treat flags as real infrastructure, with their own lifecycle, not as booleans sprinkled into `if` statements.

## Flags aren't all the same

Different kinds of flags have very different needs. Treating them all alike is the root of most flag sprawl:

| Type | Lifetime | Example | Cleanup expectation |
| ---- | -------- | -------- | -------------------- |
| Release flag | Days to weeks | Hide unfinished feature | Removed once fully rolled out |
| Experiment flag | Weeks | A/B test variant | Removed once experiment concludes |
| Ops flag | Indefinite | Circuit breaker, kill switch | Kept. This is its job |
| Permission flag | Indefinite | Entitlement, plan tier | Kept. This is config, not a temporary flag |

Treat a release flag like an ops flag, and never schedule its removal, and you end up with three-year-old conditionals that nobody remembers the reason for, still evaluated on every request.

## Evaluate flags quickly and locally

The naive version calls a flag service over the network on every check. On a busy request path, that's impossible.

Real flag systems push the rules down to each service (through an SDK, by polling, or by streaming updates), and evaluate them **locally, in memory**, against a cached copy of the rules:

```python
# Evaluation is a local, in-memory decision — no network call per check
def is_enabled(flag_key: str, context: EvaluationContext) -> bool:
    rules = local_flag_cache.get(flag_key)
    return rules.evaluate(context)  # context: user id, plan, region, etc.
```

The service refreshes its local cache in the background. So a flag change reaches every service within seconds to minutes, not instantly. That's a deliberate trade: a small delay in spreading changes, in return for zero extra latency on each request.

## Percentage rollouts need consistent hashing, not random picks

A rollout like "10% of users" must put the *same* user in the same group every time. A user flickering between enabled and disabled from one request to the next is worse than having no flag at all.

The standard approach hashes a stable ID (the user ID) together with the flag key, and turns that into a bucket number:

```python
def in_rollout(user_id: str, flag_key: str, percentage: int) -> bool:
    bucket = int(hashlib.md5(f"{user_id}:{flag_key}".encode()).hexdigest(), 16) % 100
    return bucket < percentage
```

Including the flag key in the hash matters. It makes a user's bucket for one flag independent of their bucket for another. Otherwise the same 10% of users would land in every rollout, which skews experiment results.

## The part everyone skips: removal

A flag system's real long-term cost isn't evaluation speed. It's the explosion of code paths from flags nobody removed.

The fix has to be a process, not just code:

- Every release flag gets an **owner** and an **expected removal date** when it's created.
- Dashboards highlight flags that have outlived their expected lifetime, the same way you'd flag stale branches or unused dependencies.

Without an enforced removal process, any flag system drifts towards permanent flag debt, however clean the evaluation code is.

## A good setup

- Flags live in a service that supports targeting by user, percentage and environment.
- In code: `if (flags.isOn("new-checkout", ctx))`.
- A cleanup ticket is created automatically when a flag reaches 100%.
- Security-sensitive flags are evaluated on the server.
- Risky features default to **off** if the flag can't be read ("fail closed").
- A dashboard shows who changed what, and when.
- A kill switch for a dependency outage is kept separate from experiments.

## Common mistakes

- Flags that live forever.
- Combinatorial explosion: 5 flags means 32 possible versions of your app.
- Client-side flags that reveal paid features without a server-side check.
- Flag config stored in git, so changing one needs a deploy.
- No targeting, only global on/off.
- Flags that change partway through a request, giving inconsistent results.
- Only ever testing the default path.
- A flag reused later for a different meaning.
- A default of `true` in code, so when the flag service goes down, everyone suddenly gets the feature.

The root mistake is flags without a lifecycle. Give every flag a name, an owner, an expiry date and a safe default, and delete it when it's done.

## When a flag is the wrong tool

- A one-off migration that can simply be a deploy.
- Flags aren't permissions. Use a proper authorization system.
- Don't put every CSS colour behind a flag.
- If you can't run a flag service, environment variables may be enough for a weekend.
- Experiments need statistics, not just flags.
- Some changes can be released on trunk without flags, using "branch by abstraction".
- Configuration that isn't temporary isn't a flag.
- Never hide incomplete security behind a flag.

Use flags for staged rollouts and kill switches you'll eventually remove. If a mistake could cost a user money or access, don't rely on defaults: add checks in CI, and refuse silent fallbacks that only look like success.
