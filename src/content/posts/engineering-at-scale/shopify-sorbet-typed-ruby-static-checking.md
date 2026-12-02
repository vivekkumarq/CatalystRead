---
title: "Adding Types to a Runtime: Sorbet and Static Checking in Shopify's Rails Monolith"
slug: "shopify-sorbet-typed-ruby-static-checking"
description: "How Shopify layered gradual, static type checking onto a massive dynamically-typed Rails codebase using Sorbet without freezing feature work."
publishedAt: "2025-05-20"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Ruby
  - Static Typing
sources:
  - title: "Sorbet: A Fast, Powerful Type Checker Designed for Ruby"
    publisher: "Stripe Engineering Blog"
    url: "https://stripe.com/blog"
  - title: "Shopify Engineering Blog"
    publisher: "Shopify"
    url: "https://shopify.engineering"
---

Ruby's **dynamic** nature is a big part of why Shopify's core codebase could grow to **thousands of contributors** and **millions of lines** without collapsing.

But that same dynamism makes **large-scale refactoring genuinely dangerous**:

- a **method rename**,
- an **argument reorder**,
- a **deleted class**,

can silently break a caller **three layers away**.

The only way to find out used to be **running the code**. Or worse, **shipping it**.

As the monolith grew, Shopify needed to catch that whole class of error **before deploy**, without asking thousands of engineers to give up the language they'd built their productivity around.

## Why Ruby needed gradual types

**Rewriting** the platform in a statically typed language was never realistic.

- The cost of a rewrite at that scale **dwarfs** the benefit.
- Ruby's flexibility was itself **load-bearing** for how fast Shopify shipped features.

The alternative was **Sorbet**: a type checker for Ruby, built by **Stripe** and later open-sourced.

Sorbet lets types be added **incrementally**, **file by file**, instead of requiring the codebase to be typed from day one.

That **gradual** model was the only realistic path for an application **already running in production**:

- teams could **annotate the code they owned**, when they had time,
- the rest of the codebase **kept running exactly as before**.

## Rolling out a type checker without freezing the codebase

Sorbet organizes files into **strictness levels**:

- from **`false`**, where almost nothing is checked,
- up through **`true`** and **`strict`**, where every method signature and instance variable must be typed.

Shopify's rollout leaned on that spectrum heavily:

- **new code** could be held to a **high** bar,
- the **long tail** of legacy files stayed **looser**, and got upgraded **opportunistically**.

**Method signatures** are declared with Sorbet's **`sig`** syntax, directly above the method they describe.

The checker verifies them **statically** (while editing, and in CI), and **optionally at runtime**.

```ruby
class Order
  extend T::Sig

  sig { params(customer_id: Integer, total_cents: Integer).returns(Order) }
  def self.create_for_customer(customer_id, total_cents)
    # ...
  end
end
```

**The editor sold it.** Sorbet ships as a **language server**, so engineers got:

- **autocomplete**,
- **go-to-definition**,
- **inline error checking**,

in their editors.

That made typing feel like a **productivity gain**, not a tax. A big part of why adoption **spread organically** across teams, instead of being mandated top-down everywhere at once.

## Living with a dynamic language and a type checker

**The harder problem was Rails itself.**

- **Metaprogrammed** associations,
- **dynamically defined** methods,
- **ActiveRecord's runtime magic**,

don't map cleanly onto static analysis.

Shopify, and the wider Sorbet ecosystem, invested in tooling that **generates type signatures** (**RBI** files) for these dynamic constructs.

Effectively, it **teaches the checker** about patterns it can't see by reading the source directly.

That tooling had to be **maintained continuously**, as the schema and codebase evolved.

So type coverage became an **ongoing infrastructure commitment**, not a one-time migration project.

## How gradual typing in a giant Rails app goes wrong

Sorbet at Shopify is a **long ratchet** through a Rails monolith:

- **typed signatures** where they pay off,
- **untyped leftovers** where they don't yet.

**A "100% typed" mandate.** A mandate of **"100% typed"** that produces **`T.untyped` wallpaper**, and a **slower CI**, with **no fewer incidents**.

A mid-size version:

- type the **money path**,
- the **permissions path**,
- **public module interfaces**, first.

Keep a **metric of strict files** that only ever **moves up**.

**Expensive runtime checks.** **Runtime checks** that are **too expensive** on hot loops.

**Lying gem signatures.** **RBI files for gems that lie**, so the checker is **green**, and production **raises**. Treat gem RBIs as a **security and reliability** surface.

**Merge-conflict hell.** **Merge-conflict hell** in huge signature files.

- **Generate** what you can.
- Avoid **reformatting the world** in the same PR as a behaviour change.

**Rails DSLs.** **Rails DSLs** (callbacks, magic associations) fight the type system. **Wrap them at the boundary**, rather than typing every metaprogram.

**`T.unsafe` bypasses.** Teams will **bypass with `T.unsafe`** to ship. Make that a **review comment**, and a **dashboard**.

**Funding it.** Shopify could staff a **types team**. You should staff **one hour a week** to shrink untyped call sites in **one core package**.

**The point** is **fewer nil incidents**, and **safer refactors**. Not a badge.

**Slow or flaky CI kills the bet.** If CI type-checking is **flaky**, or takes **20 minutes**, people will skip it, and the whole bet collapses.

## What to take away

- Gradual typing lets you add safety to a legacy codebase incrementally, file by file, instead of demanding a rewrite or a big-bang migration.
- Editor integration (autocomplete, inline errors) drives organic adoption far better than a mandate alone.
- For frameworks with heavy metaprogramming, budget real, ongoing effort for tooling that bridges dynamic patterns to static analysis.
- Let teams choose a strictness level per file, so the pace of adoption matches the risk and value of typing that particular code.
