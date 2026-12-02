---
title: "Why Slack Bet Its Backend on Hack Instead of Leaving PHP Behind"
slug: "slack-php-hack-hhvm-migration"
description: "How Slack moved its large PHP codebase onto Hack and HHVM, gaining static typing and JIT performance without a rewrite in a different language."
publishedAt: "2025-09-18"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Hack
  - HHVM
  - PHP
sources:
  - title: "Taking PHP Seriously"
    author: "Keith Adams"
    publisher: "Slack Engineering"
    url: "https://slack.engineering"
---

Slack's backend started life as a fairly ordinary **PHP** application.

For a long time, that was an entirely reasonable choice:

- PHP is **easy to hire for**,
- **fast to iterate** in,
- and was **never** the real bottleneck in Slack's early years.

But as the codebase **and** the engineering team both grew substantially, the properties that make PHP pleasant for a **small** team started working **against** a **large** organization trying to ship safely and quickly:

- **no static types**,
- **dynamic everything**,
- a **forgiving runtime**.

The industry-standard response is usually **"rewrite it in a typed, compiled language"**.

Slack took a different, less obvious path: **stay on PHP-shaped code**, but **change the runtime, and the language itself**.

## Why a full rewrite wasn't the answer

A ground-up **rewrite** of a large, load-bearing production codebase is an enormous undertaking, with a specific, underappreciated risk:

- it **freezes feature work** on the old system while the new one catches up, often for **years**,
- it **discards** a huge amount of accumulated, battle-tested **business logic** nobody wants to re-derive from scratch.

Slack's engineering leadership included engineers with **direct prior experience building HHVM and Hack at Facebook**.

They argued that most of what actually hurt about PHP at scale **wasn't inherent to PHP-like syntax**. It was:

- the **lack of static typing**,
- the **performance ceiling** of the standard **Zend** runtime.

**Both** were solvable **without throwing away the codebase**.

## HHVM and Hack: same shape, different guarantees

**HHVM** (the HipHop Virtual Machine) is a runtime that executes PHP-family code with a **just-in-time (JIT) compiler**, instead of the Zend engine's **interpreter**.

It was built specifically to make PHP-shaped code run **dramatically faster** under real production load.

**Hack** is a language that grew out of the same effort:

- **syntactically close enough to PHP** that existing code could be **migrated incrementally**, not rewritten wholesale,
- with an **opt-in static type system** on top.

Engineers can **annotate function signatures**, and catch a large class of bugs at **type-check time**, instead of discovering them in production.

```text
PHP source (Zend-style) --> gradually annotated with Hack types --> HHVM JIT execution
```

**Incremental adoption was the key.** That incremental path mattered enormously at Slack's size.

- Engineers could add type annotations **a file or module at a time**.
- Hack's type checker could run against a codebase that was **still partly untyped**.
- The **whole system** didn't need to be typed and migrated before **any** of it shipped.

**Untouched** code kept running. **Converted** code got both a **safety net** and a **performance boost**.

## Making the runtime swap invisible to the product

The harder part of this kind of migration isn't the language work.

It's **operating two execution models** against one production system **while the migration is in flight**, and keeping request behaviour, error handling and performance **correct throughout**.

Slack had to validate that **HHVM's JIT-compiled** execution **matched the semantics** engineers had relied on under the **Zend interpreter** for years.

That meant catching the inevitable **edge cases** where "PHP-compatible" runtimes **diverge subtly** from actual PHP behaviour.

Doing that **without visible disruption** meant rolling the runtime change out **carefully**, monitoring **correctness and latency at every step**, instead of flipping a global switch and hoping the semantics matched.

## How a Hack/HHVM move goes wrong

Slack's PHP-to-Hack/HHVM path was a bet to **keep** a huge web codebase, and **gain** types and performance.

**Split brain.** **Split brain**: some boxes on **HHVM**, some on **PHP**, with subtle differences in:

- **JSON encoding**,
- **integer overflow**,
- **extension availability**,

producing bugs that only reproduce **on one host**.

A mid-size version:

- a **canary fleet**, with **identical traffic shape**,
- a **diff of responses** on a sample of endpoints, **before** a cutover.

**Missing extensions.** **Extensions.** The one C extension your **SSO library** needs **won't be there**. **Inventory them.**

**Laptops on a different runtime.** **Developer laptops that stay on PHP** while CI is on Hack. "Works on my machine" returns, with extra steps.

Borrow **version pinning** for local development (with Nix, or Docker).

**Typing migrations change runtime too.** **Typing migrations**, even purely mechanical ones, can still **change runtime behaviour**, through `strict` modes and new **warnings-as-errors**.

**Roll out the type checker separately from the VM.**

**Rare-payload type errors.** **Type errors that only appear on rare payloads** will show up as **customer-visible 500s**, unless you've **fuzzed the typed boundaries**.

**Is it worth it for you?** Slack could staff this because the **monolith was the product**.

If your PHP is already **a few Laravel services**, a language move may cost more than **fixing the hot queries**.

The transferable lesson is a **gradual, production-compared** runtime migration, not a weekend flag flip:

- keep a **rollback image**,
- measure **95th-percentile CPU** and **histograms of error classes**, not just "it boots".

## What to take away

- Before committing to a full rewrite in a new language, check whether the real pain points (missing types, runtime speed) can be solved by changing the runtime, or adding incremental typing to what you already have.
- Prioritize an incremental, file-by-file (or module-by-module) migration path, where typed and untyped code coexist, over a flag-day cutover, especially for large codebases full of accumulated business logic.
- Hire deliberately for runtime and language expertise when a migration like this is on the table. The people who built HHVM and Hack the first time understood the trade-offs in ways a team starting from scratch couldn't.
- Treat "same syntax, different runtime" migrations with the same operational care as any major systems change. Subtle semantic differences between runtimes are exactly the bugs that only show up under real production load.
