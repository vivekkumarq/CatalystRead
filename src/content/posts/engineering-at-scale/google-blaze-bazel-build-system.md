---
title: "Blaze and Bazel: The Build System a Monorepo Requires"
slug: "google-blaze-bazel-build-system"
description: "How Google's internal Blaze build system, and its open-source descendant Bazel, made fast, reproducible builds possible across a codebase of billions of lines."
publishedAt: "2026-05-19"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Developer Tools
  - Build Systems
sources:
  - title: "Bazel Documentation"
    publisher: "Bazel"
    url: "https://bazel.build"
  - title: "Google Open Source Blog"
    publisher: "Google"
    url: "https://opensource.googleblog.com"
---

A monorepo with **billions of lines of code** creates a build problem ordinary build tools weren't designed for.

You can't afford to rebuild the whole codebase, or even naively *check* whether the whole codebase needs rebuilding, every time one engineer changes one file.

Traditional tools like **Make** work fine for a single project's dependency graph. They scale poorly to a codebase where one build might depend, transitively, on **thousands** of internal libraries, maintained by teams the person building has never spoken to.

Google's answer was **Blaze**, the internal build system underneath almost everything the company builds. It was later released publicly as a reimplemented, open-source version called **Bazel**.

## Hermetic, reproducible builds are non-negotiable

Blaze's founding principle is that builds must be **hermetic**.

Given the same source code and the same build inputs, a build should produce **byte-for-byte identical output**, regardless of:

- which machine ran it,
- what else was installed on that machine,
- what time it ran.

It sounds obvious, but most build systems don't actually guarantee it. They quietly depend on whatever compiler version, system libraries or environment variables happen to be on the build machine. That's exactly where "works on my machine" bugs come from.

**Hermeticity is what makes aggressive caching safe.** If a target's inputs (source files, dependencies, build flags) haven't changed, Blaze can **reuse** a previously built output, instead of rebuilding.

Because builds are hermetic, that cached output is provably identical to what a fresh build would produce.

At Google's scale, this caching is extended to a **distributed remote cache** shared across the whole engineering organization. So most engineers' builds are mostly **cache hits**. Someone else has already built most of what you depend on, and you only pay for what actually changed.

## Declared dependencies, not automatic discovery

Blaze and Bazel require every build target to **explicitly declare its dependencies**, instead of the build system inferring them by scanning source files for imports.

That's more upfront work for engineers. But it gives the build system a **precise, complete dependency graph**, which it uses to:

- parallelize builds aggressively,
- work out exactly what needs rebuilding after a change,
- support tools like **large-scale automated refactoring**, which depend on knowing the graph accurately, not approximately.

It also prevents a common failure in looser build systems: code that compiles **by accident**, because of an unintended, undeclared dependency that happens to be present in the build environment.

## From internal tool to industry standard

Google open-sourced its reimplementation, Bazel, in 2015.

It's since been adopted well beyond Google, by companies with large multi-language monorepos (or multi-repo builds) that need the same hermetic, cacheable, precisely tracked builds.

That adoption is itself evidence that Blaze's problems weren't unique to Google's scale. They show up, in smaller form, anywhere a codebase and team grow past what ad hoc build scripts and Makefiles can comfortably handle.

## What broke as they scaled

**Make doesn't know the whole graph.** Make and recursive CMake don't know the whole graph of a billion-line monorepo.

Blaze, and Bazel, require **hermetic, declared dependencies**, so remote cache hits are actually correct.

What broke earlier systems was:

- **hidden dependencies** ("it worked on my machine"),
- **non-reproducible outputs** that poisoned the cache.

**Google's build is a distributed system**: a scheduler, workers, and a content-addressed cache.

**Bazel has real costs for smaller teams.**

- **BUILD-file boilerplate.**
- **Fighting languages** that expect implicit imports.
- **Non-hermetic actions** that silently break remote execution.
- **Test sprawl** still needs a test strategy (running only affected targets), or CI time dominates.

Bazel shines when the graph is huge and cache hits matter. It's heavy for a 20-file app.

(The public record is the CACM paper on Google's monorepo, and the Bazel docs. There's no separate academic paper describing Blaze itself.)

## The same idea for a smaller team

- Pin your dependencies.
- Run tests in CI.
- Cache `node_modules` and pip downloads.
- Adopt Bazel when several languages, and a large graph, make incremental builds the bottleneck.
- Practise hermeticity: no undeclared network access in tests.
- Use a vendor's remote cache, if you can't run your own.

## What to take away

- Hermetic builds (the same inputs always give the same output, on any machine) are the prerequisite for safe caching. Without hermeticity, caching just produces subtle bugs.
- Explicit dependency declarations cost more upfront, and pay off heavily once you need reliable incremental builds, or accurate large-scale refactoring tools.
- A shared remote build cache across your whole engineering organization can turn most builds into cache hits, cutting build time dramatically, at almost no cost to correctness.
- Build-system investment grows in value with codebase and team size. It's reasonable for a small team to stay on simpler tools far longer than Google did.
- If you're already fighting flaky or environment-dependent builds, that usually means hermeticity is missing, not that you need more caching.
