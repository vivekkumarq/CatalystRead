---
title: "Hack and HHVM: Making PHP Fast and Typed at Facebook's Scale"
slug: "meta-hack-hhvm-typed-php-at-scale"
description: "How Facebook rebuilt PHP's execution model with HHVM and added a type system with Hack, without forcing a rewrite of its enormous existing codebase."
publishedAt: "2025-07-10"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - Programming Languages
  - Performance
sources:
  - title: "Hack: A New Programming Language for HHVM"
    publisher: "Facebook Engineering"
    url: "https://engineering.fb.com"
---

For its first several years, Facebook's website was a large, fast-growing **PHP** codebase.

As originally implemented, PHP had a very specific problem at Facebook's scale.

The standard **Zend interpreter** executed PHP by **walking an abstract syntax tree at runtime**. That's reasonable for a scripting language serving modest traffic. It's genuinely expensive when **every page view**, across a huge user base, re-interprets the same code paths.

**Rewriting** in another language wasn't realistic:

- too much institutional knowledge and working product logic lived in that PHP,
- thousands of engineers already knew how to work in it.

The problem had to be solved **underneath** the language, not around it.

## HipHop, then HHVM: compiling PHP instead of interpreting it

**First attempt: HipHop for PHP.** It compiled PHP source into **C++**, and then into a native binary, **ahead of time**.

That source-to-source transformation sidestepped the interpreter entirely. It worked, but ahead-of-time compilation had real friction:

- the **compile step was slow**,
- PHP's **dynamic features** didn't always translate cleanly into statically compiled C++.

**Second attempt: HHVM** (the HipHop Virtual Machine). It took an approach borrowed from mature managed runtimes like the JVM: a **just-in-time (JIT) compiler**.

- It translates PHP into machine code **at runtime**.
- It compiles **hot code paths** as they're actually used, instead of trying to predict everything ahead of time.

That gave Facebook something close to **native execution speed**, while keeping PHP's dynamic, interpreted-language ergonomics for developers.

## Hack: opt-in static typing on the same runtime

Faster execution solved one problem. It didn't solve a second one, which got worse as the codebase and engineering headcount grew.

**PHP's dynamic typing** made it easy to introduce bugs a type checker would have caught immediately. And those bugs got harder to track down the larger the codebase became.

Facebook's answer was **Hack**: a language that added a **static type system** on top of the **same HHVM runtime**.

- **Existing PHP code** kept running, unmodified, on HHVM.
- **New or updated code** could add **type annotations**, and get compile-time checking.

That **gradual-typing** approach let Facebook capture much of the safety benefit of static types, **without stopping the organization** for a big-bang migration.

## Why gradual adoption mattered more than the language design

Hack's type system design mattered (generics, nullable types, collections).

But what made the effort actually **land** inside Facebook was that both HHVM and Hack were built to be **adopted incrementally**:

- on the **existing** codebase,
- by an organization that **couldn't stop shipping** product features to do a rewrite.

That constraint shaped both projects as much as any language-design decision. Performance and safety were treated as things to **retrofit** under and around a live, constantly changing codebase. Not preconditions that required a clean slate.

## What a mid-size team can borrow

Facebook couldn't stop writing PHP. So they **made PHP fast**, then **gradually typed** it.

Mid-size teams rarely need HHVM. But they often need **the same sequence**:

1. **Keep** the language the staff already knows.
2. Invest in a runtime or JIT that's **actually measured**.
3. **Add types** where the blast radius of a wrong data shape is production data loss.

**Sorbet** at Stripe and **Hack** at Facebook are the same political move: **don't wait for a greenfield rewrite**.

## How gradual typing goes wrong

**Too many escapes to `any`.** A gradual type system with too many escapes to "any". The checker goes green, the production types are fiction, and a refactor still ships bugs.

Borrow a **ratchet**:

- **New files** must be strict.
- **Boundary APIs** must be typed.
- **Untyped calls** from typed code are errors.

**Benchmarks that lie.** A VM or JIT that's faster in synthetic benchmarks, and slower on real request shapes, because of warm-up, extension compatibility, or a library pinned to an old interpreter. **Run production-like traffic** before a cutover.

**A split organization.** Splitting the organization into "typed services" and "legacy PHP", without a shared request path. You'll debug encoding bugs at the boundary forever.

HHVM's lesson is that a huge codebase moves through **mechanical migration and CI gates**, not inspiration.

If you can't parse your app's syntax tree, you're not ready for a language-level migration.

## What to take away

- A JIT compiler that optimizes hot paths at runtime can close most of the performance gap with a compiled language, without giving up a dynamic language's ergonomics.
- Gradual, opt-in typing lets a codebase capture much of the value of static types incrementally, without a disruptive full rewrite. Consider it before assuming a language migration is the only route to safety.
- Performance and safety problems in a codebase you can't pause are usually best solved underneath or around the existing code, not by replacing it wholesale.
- Building your own runtime only pays off at genuine scale. Most teams are better off adopting an existing fast, typed language. But the underlying lesson (meet your codebase where it is) applies broadly.
