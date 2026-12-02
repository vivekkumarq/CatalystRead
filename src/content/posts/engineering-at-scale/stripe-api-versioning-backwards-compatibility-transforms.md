---
title: "How Stripe Keeps a Decade of API Versions Backwards Compatible"
slug: "stripe-api-versioning-backwards-compatibility-transforms"
description: "Stripe's approach to API versioning uses per-account pinned versions and request/response transforms instead of forcing every integration onto the latest shape."
publishedAt: "2025-08-09"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - API Design
  - Backwards Compatibility
---

Most APIs handle breaking changes the same way:

1. Bump a **major version number**.
2. Ask every integrator to **migrate on their own schedule**.

In practice, old versions get **deprecated**, integrators **scramble**, and some get **left behind** entirely.

Stripe's payments API sits underneath businesses that **can't afford a broken integration**. A checkout flow that silently starts failing is a **direct revenue hit**.

Stripe's public engineering writing describes a different approach:

- Every account is **pinned** to the **exact API version** that was live when it first integrated.
- That version **keeps working indefinitely**.

## Dated versions instead of major and minor numbers

Stripe issues a **new API version, named by a date**, whenever a change would otherwise **break** existing integrations. For example:

- a field is **renamed**,
- a response **shape changes**,
- a parameter becomes **required**.

**How pinning works:**

- A **new** Stripe account is automatically pinned to whatever version is **current at sign-up**.
- Every request from that account is served **as if that version were still the live API**.
- That holds even **years later**, and even after Stripe's internal API has moved far beyond it.

So Stripe runs a **long tail of active versions** in production at once, not just a couple of supported major versions.

## Transformations, not forked code paths

What makes this sustainable: Stripe **doesn't** keep a separate implementation of the API for each version.

**Internally there's one current implementation.** Each breaking change is captured as a **small, isolated transformation**. It's a function that:

- **adjusts the incoming request** from the old version's shape into the **current** shape, before it reaches business logic,
- **adjusts the outgoing response** from the current shape **back** into the old version's shape, before it's returned.

A request from an account pinned to a version from **several years ago** passes through the **chain of transforms** for every version between then and now, **in sequence**, before reaching current code.

That keeps:

- the actual **business logic** on **one path**, and testable,
- **compatibility** as a **composable layer at the edge**, where each piece can be reviewed on its own.

## Why this trade-off makes sense for Stripe

**The cost is real.**

- The transform chain **grows** over time.
- Every new breaking change adds a link that has to **keep working** for the life of the API.

Stripe accepts that cost because the alternative is **worse for a payments API**: periodically forcing **thousands of businesses** to update their code **on Stripe's timeline**.

A broken integration means **lost transactions**, and support burden customers didn't sign up for.

**This isn't a universal answer.** It makes the most sense when your API sits underneath **many independent, often unmaintained** integrations, where a forced migration is **expensive** for your users, not just inconvenient.

## How API versioning goes wrong

Stripe pins each account to a version, and transforms responses so **old SDKs keep working**.

**A transform that's almost right.** A **renamed field copied incorrectly** for one version means a **silent minority** of users **mis-parse amounts**.

A mid-size version:

- **explicit** versions,
- **additive** changes by default,
- a **compatibility suite** of **recorded responses per version**, run in CI.

**Forgetting request bodies.** Version **request bodies**, not just responses. A new **required** field that old clients leave out must have a **safe default**, not a **400 error** that breaks checkout.

**SDK and dashboard disagree.** **SDKs pinned to a different version** than the dashboard's, so docs and behaviour disagree. **Show the pin in the dashboard.**

**A museum of transforms.** Transforms pile up into a **museum of edge cases**. Budget time to **retire old versions using usage metrics**, not gut feeling.

**Reusing keys.** **Never reuse a JSON key with a new meaning.**

**What you can afford.** Stripe can afford a **compatibility team**. You can afford:

- a `changelog.md` that's **enforced by tests**,
- a **six-month deprecation**, with emails.

**Internal clients count too.** Even with **only internal clients**, still version. **Mobile app binaries linger** for months.

The lesson worth borrowing: treat the API as a **program that lives forever**, with adapters. Not "we'll bump the major version and everyone will update". **They won't.**

**Money fields.** Transforms that touch **money fields** need **golden fixtures**: amounts in **several currencies**, plus **zero and negative** edge cases. A one-line mapping bug is a **bookkeeping incident**, not a docs nitpick.

**Retiring a version.** When you finally retire a version, ship a **read-only compatibility report per account**, so support can point at **real usage** instead of guessing.

## What to take away

- Decide whether breaking changes should be absorbed by you (with a compatibility layer) or by your API consumers (with forced migrations). The answer depends on how many integrators you have, and how costly a broken integration is for them.
- Representing each breaking change as an isolated, composable transform keeps your core business logic on one code path, instead of forking it per version. That's far easier to reason about and test.
- Pinning behaviour to "whatever was current when you joined" is a simple default. It avoids surprise breakage, without making consumers opt into a version explicitly.
- Every compatibility strategy has an ongoing maintenance cost. Budget for it explicitly, instead of treating backwards compatibility as free once the mechanism exists.
