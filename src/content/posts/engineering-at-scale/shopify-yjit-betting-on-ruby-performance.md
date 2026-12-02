---
title: "Betting on Ruby: How Shopify Made Rails Fast Enough for Commerce"
slug: "shopify-yjit-betting-on-ruby-performance"
description: "Shopify funded a just-in-time compiler for Ruby instead of rewriting its monolith, turning YJIT into a core piece of commerce infrastructure."
publishedAt: "2025-06-03"
updatedAt: "2026-09-16"
category: "Shopify"
tags:
  - Engineering at Scale
  - Shopify
  - Ruby
  - Performance
---

When a platform processes checkout for **hundreds of thousands of merchants**, "just rewrite it in a faster language" sounds tempting, and is **almost always wrong**.

Shopify's core platform has been a **Ruby on Rails monolith** since its earliest days.

As traffic grew into the **billions of requests**, the company didn't walk away from that investment. It made a different bet: **make Ruby itself faster**.

That bet became **YJIT**: a **just-in-time (JIT) compiler**, built **into the Ruby interpreter**, funded and staffed largely by **Shopify engineers**, working alongside **Ruby core contributors**.

## Why not just rewrite it?

**Rewrites are risky.** Rewriting a mature, revenue-critical monolith carries **enormous risk**:

- **months or years** of feature freeze,
- **subtle behaviour regressions**,
- a **moving target**, as the old system keeps shipping changes.

Shopify's **checkout**, **storefronts** and **admin** all sit on the **same Rails codebase**, which **thousands** of internal developers touch every day.

**Ruby's speed ceiling was a real cost.** Ruby's **expressiveness** had made that developer speed possible.

But the interpreter's historical **performance ceiling** was a **real cost** at Shopify's scale, especially during traffic spikes like **flash sales**.

**Speed without losing velocity.** Instead of trading developer **velocity** for speed, Shopify's **language runtime team**, led by researcher **Maxime Chevalier-Boisvert**, built a JIT designed to speed up **real-world Ruby workloads**, not synthetic micro-benchmarks.

## A JIT that respects how Ruby is actually written

YJIT uses an approach called **"lazy basic block versioning"**:

1. It **compiles small units of code incrementally**, as they **actually execute**.
2. It **specializes** the compiled code for the **types and shapes** it observes at runtime.
3. It **falls back gracefully** when those assumptions don't hold.

That mattered because Rails applications lean heavily on Ruby's **dynamic** features:

- `method_missing`,
- **metaprogramming**,
- **monkey-patched** core classes.

These make aggressive, whole-program optimization **difficult**.

Instead of trying to **out-clever** those patterns, YJIT was **tuned against production-representative benchmarks** from **real Rails applications**, including Shopify's own.

**Shipped upstream, for everyone.** YJIT shipped as **experimental** in **Ruby 3.1**, and became production-ready enough that Shopify **turned it on** for its own **storefront and checkout** traffic.

Shopify reported **meaningful reductions** in response times, and in infrastructure needs, **without touching application code**.

Because YJIT lives **upstream in CRuby**, not in a Shopify-only fork, **every Rails shop** running a modern Ruby got the **same speed-up for free**.

That was a **deliberate** choice: **fix the ecosystem**, instead of building a **private** advantage.

```ruby
# No application code changes needed —
# YJIT is enabled at the interpreter level
RUBY_YJIT_ENABLE=1 ruby app.rb

# or via Ruby's own flag
ruby --yjit app.rb
```

## Performance as a platform investment, not a one-off project

What makes this story durable is that Shopify treated **Ruby performance as ongoing infrastructure**, not a one-off optimization sprint.

The YJIT team kept iterating **for years** after the first release, chasing:

- **warm-up** time,
- **memory** overhead,
- **edge cases** discovered in production Rails apps.

Shopify also invested in tooling to **profile and simulate Black-Friday-scale load** against YJIT-compiled code **before** rollouts.

A JIT's behaviour under **sustained peak** traffic differs meaningfully from a **quick benchmark** run.

**The payoff** didn't show up as one headline number. It showed up as **sustained capacity headroom**: the **same fleet** handling **more** checkout traffic, **without** a proportional increase in servers.

## How betting on a language JIT goes wrong

YJIT is Shopify's bet that Ruby can **stay** the language of the monolith, and still get closer to systems-language efficiency on hot paths.

A mid-size version: **measure YJIT** (or the equivalent runtime flag) **on a production-like replay**, before turning it on fleet-wide.

JITs have **warm-up**, **memory** and **crash-surface** risks a conference benchmark **won't show**.

**Missing the minority.** Enabling the JIT **globally**, watching **average CPU drop**, and **missing** that a **minority of shops**, with **unusual gems**, hit a **compiler bug**, or a **memory cliff**.

**Roll out by pod, or by percentage**, with a **fast flag to turn it off**.

**Native extensions.** **Native-extension gems** that assume a **different VM shape**. The crash is **in C**, while the dashboard **blames Ruby**. **Pin versions.**

**A JIT can't fix a missing index.** Celebrating a JIT win, while an **N+1 query** still dominates the request. **A JIT can't fix a missing index.**

Pair runtime work with **the same profiles** that justified it.

**Rewriting for the wrong reason.** Shopify can **fund CRuby contributors**. You can still turn on YJIT on a recent Ruby, and **contribute reproductions**.

**Don't rewrite** the monolith in another language because a 99th-percentile latency is bad, **until** a profile says **the interpreter is the limit**.

**Language bets fail when they're identity.** They work when they're a **measured increment, with a kill switch**.

## What to take away

- Before rewriting a critical system in a "faster" language, measure whether the real bottleneck is the language or the architecture around it. Often it's the latter.
- Investing upstream, in the language or framework your stack depends on, can pay off more broadly than a private fork or workaround.
- Benchmark against your own representative workloads, not synthetic suites. Dynamic languages behave very differently under real, metaprogramming-heavy code.
- Treat performance work as continuous infrastructure with its own roadmap, not a single project with a finish line.
