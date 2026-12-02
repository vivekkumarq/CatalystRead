---
title: "Nucleus: Rewriting Sync in Rust"
slug: "dropbox-nucleus-sync-engine-rust-rewrite"
description: "Why Dropbox rebuilt its core sync engine from a decade-old Python codebase into Nucleus, a new engine written in Rust, and what it took to ship it."
publishedAt: "2025-07-02"
updatedAt: "2026-09-16"
category: "Dropbox"
tags:
  - Engineering at Scale
  - Dropbox
  - Rust
  - Sync
sources:
  - title: "Rewriting the heart of our sync engine"
    publisher: "Dropbox Tech Blog"
    url: "https://dropbox.tech"
---

Dropbox's original **sync engine** was, in a very real sense, the product.

It was the code that noticed a file had changed on your laptop, and got that change onto every other device, correctly, without silently corrupting or losing anything.

It had been written in **Python** in the company's earliest days, and had collected more than a decade of fixes, edge cases and platform-specific behaviour.

It worked, and worked well by most measures. But it had become genuinely hard to extend:

- **Python's dynamic typing** made large refactors risky.
- **Its performance ceiling** was a real constraint for a background process meant to be invisible to users.
- **Years of organic growth** had left logic tangled in ways that made new features slow and dangerous to add.

## Why not just keep patching it?

For years, Dropbox's engineers *did* keep improving the existing engine bit by bit.

But a sync engine has a property that makes endless patching risky: **correctness bugs are almost invisible, until they aren't**. By the time one shows up as a support ticket, real user data may already be at risk.

As features grew (selective sync, smart sync, ever-larger numbers of files per account), the old architecture made correctness steadily harder to reason about.

At some point, a **from-scratch rewrite on a stricter foundation** becomes the safer bet, even though rewriting core client software is one of the riskiest projects an engineering organization can take on.

## Why Rust?

The team chose **Rust** for exactly the properties Python couldn't offer.

**It catches whole classes of bugs at compile time.** Strong static typing and the borrow checker catch data races, null dereferences and use-after-free at compile time, instead of in production, on a user's laptop.

For a system whose whole job is *not* to corrupt or lose files, eliminating memory-safety and concurrency bugs by construction was worth the steeper learning curve, and the slower start.

**Its performance matters directly.** Rust's performance is close to C and C++. Sync runs continuously on users' own hardware, competing for CPU and battery with everything else. A lighter, faster engine is a better neighbour on a laptop that's also running a video call, or an IDE.

## Nucleus

The rewritten engine, called **Nucleus** internally, models the sync problem much more explicitly than the old one.

It represents:

- the state of the **local filesystem**,
- the state of the **remote account**,

as **data structures** the engine can reason about and reconcile, rather than as a web of imperative logic.

That structure made it dramatically **easier to test**. Sync bugs that used to require reproducing exact timing and filesystem conditions could increasingly be captured as **deterministic test cases**.

Shipping Nucleus wasn't one cutover. It rolled out **gradually** across Dropbox's users, with the old and new engines running **in parallel** on subsets of traffic, so their behaviour could be compared before the Python engine was retired.

## What broke as they scaled

**Sync is a distributed system that lives on laptops.** It has to cope with:

- concurrent edits,
- partial writes,
- sleep and wake,
- flaky Wi-Fi,
- a decade of Python special cases for every operating system.

The real break wasn't "Python is slow" in the abstract. It was CPU and memory use when syncing large trees, lock and contention bugs, and being unable to reason about a giant stateful process that must **never drop a user's file**.

**Shipping meant comparing, not trusting.** Shipping Nucleus meant running both engines, comparing the filesystem outcomes, and migrating users gradually. A sync rewrite that's twice as fast, but occasionally duplicates a folder, is a support apocalypse.

**Rust doesn't solve the spec.** Rust's compile-time checks help with memory bugs. They don't help with "two writers, one file: whose modification time wins?" That's still a specification question.

And cross-platform filesystem behaviour (macOS FSEvents versus Windows) remains the long tail.

## The same idea for a smaller team

If you maintain a client daemon:

- separate the sync algorithm from the UI,
- keep a file-level checksum log,
- test concurrent edits.

Only rewrite in Rust once you have a corpus of sync scenarios, and a shadow engine to compare against.

Most products should use an existing sync library. If Python is fine at your tree sizes, spend the time on conflict UX, not a new runtime.

## What to take away

- A decade-old core system isn't automatically a liability. But if its architecture actively resists the correctness or performance work you now need, consider a rewrite, not just another patch.
- For code where a subtle bug means silent data loss, language-level guarantees (memory safety, strong typing) are worth the ramp-up time.
- Model your core state explicitly, as data structures you can test deterministically, instead of scattered imperative logic. It pays off directly in test coverage.
- Roll out risky core rewrites gradually, running old and new in parallel and comparing outcomes, rather than betting everything on one cutover.
- Client-side background processes are held to a different bar from servers. CPU and battery use are close to correctness concerns for software that shares a machine with the user.
