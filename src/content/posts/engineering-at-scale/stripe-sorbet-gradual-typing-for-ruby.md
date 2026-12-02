---
title: "Sorbet: Bringing Static Types to Millions of Lines of Stripe's Ruby"
slug: "stripe-sorbet-gradual-typing-for-ruby"
description: "Why Stripe built its own type checker, Sorbet, instead of rewriting its large Ruby codebase, and how gradual typing let adoption happen incrementally."
publishedAt: "2026-05-12"
updatedAt: "2026-09-16"
category: "Stripe"
tags:
  - Engineering at Scale
  - Stripe
  - Ruby
  - Developer Tools
---

Stripe's core API, and much of its backend, were built in **Ruby**, chosen partly for **developer productivity** in the company's early years.

That same productivity-focused **dynamism** became a liability as the codebase grew into **millions of lines**, and the team into **hundreds of engineers**.

Because Ruby is **dynamically typed**, whole classes of bugs were only caught **at runtime**, sometimes **in production**, instead of before code shipped:

- calling a **method that doesn't exist** on an object,
- passing the **wrong type of argument**.

For a payments company, a runtime error in the wrong code path **isn't a minor inconvenience**.

## Why a rewrite wasn't the answer

The obvious alternative, **rewriting** the codebase in a **statically typed language**, wasn't realistic for a large, constantly evolving Ruby codebase supporting a live business.

A rewrite of that scale would:

- take **years**,
- **freeze feature velocity**,
- introduce **enormous risk** of its own,

all to solve a problem a **well-designed tool** could address **without touching most of the existing code**.

So Stripe built **Sorbet**: a **type checker for Ruby**.

- Existing code **keeps running unchanged**.
- **Type annotations** are added **gradually**, where they give the most value.

## Gradual typing as the adoption strategy

Sorbet's central design choice is **gradual typing**.

Files and methods can be typed **incrementally**, at whatever **strictness** a team is ready for. There's **no need** to type the entire codebase before getting any benefit.

**A file's journey** might look like:

1. **Completely untyped.**
2. A level where Sorbet **checks it opportunistically**.
3. Eventually, **full strict typing**.

And **other, unrelated files** don't have to move at the same pace.

So Stripe got **real value early** (catching a meaningful class of bugs **while developing**, not at runtime) from the parts engineers chose to type **first**: usually the **most critical** or **most bug-prone** code.

No waiting for a **company-wide migration** to finish.

```ruby
# typed: strict
sig { params(amount: Integer, currency: String).returns(Charge) }
def create_charge(amount, currency)
  # ...
end
```

## A fast checker built for a huge codebase

**Performance mattered as much as the typing model.**

A type checker that takes **minutes** on every save is one engineers **route around**.

Sorbet was built for **speed**, because it had to check **millions of lines** fast enough to run **continuously in editors** while engineers type, not just as a **slow CI gate** once per pull request.

Stripe **open-sourced** Sorbet in **2019**. It's since been adopted at other companies with large Ruby codebases facing the same tension between **dynamic-language productivity** and **static-typing safety**.

## How gradual typing goes wrong

Stripe's Sorbet work is gradual typing across a huge Ruby estate, with a culture that **types the boundaries money crosses**.

A mid-size version:

- a **type checker in CI**,
- **strict** typing on **new money-handling files**,
- **generated signatures** for the HTTP layer, so params aren't just a `Hash`.

Skip a rewrite in a typed language if your **team is Ruby-shaped**.

**Untyped at the core.** `T.untyped` **at the heart of charging**, which makes the rest of the type system **theatre**.

**Expensive runtime checks.** **Runtime type checks** on a **hot parser** that show up as **CPU** during a peak you thought you'd paid for with Kubernetes. **Measure.**

**Invisible metaprogramming.** **DSLs and metaprogramming** the checker can't see. **Wrap them.**

**Broken interface files.** **Gem updates** that ship **broken RBI files** turn the build red. **Pin and vendor** the interface files you rely on.

**Start small.** Stripe staffs **language tooling**. You can adopt **Sorbet or RBS on one package**, and expand.

The lesson is the same as **Facebook's Hack**: **don't wait for a greenfield project**.

**Optional checks.** **If the CI type check is optional, it will be ignored.** Make it **blocking** for the paths you care about.

**Slow checks.** **Keep it fast.** A **ten-minute** type check is a tax that teaches people to **bypass it**. **Incremental checking** is part of what makes the type bet reliable.

## What to take away

- When a language or platform limitation causes real bugs, a rewrite is rarely the first thing to reach for. A tool that layers safety onto the existing codebase can deliver most of the benefit, with a fraction of the risk and time.
- Gradual, opt-in adoption lets teams get value from the highest-priority code immediately, instead of blocking every benefit on a full migration finishing.
- Tooling slow enough to break an engineer's flow gets bypassed, however good it is in principle. Treat speed as a first-class requirement.
- An internal tool is worth open-sourcing when your problem (here, dynamic-language safety at scale) is shared widely enough that a broader community can share the maintenance.
