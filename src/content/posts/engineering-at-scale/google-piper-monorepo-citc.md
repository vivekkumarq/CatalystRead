---
title: "Why Google Keeps Billions of Lines of Code in One Repository"
slug: "google-piper-monorepo-citc"
description: "Inside Piper and Client in the Cloud, the infrastructure that lets Google run a single monorepo at billions of lines of code without collapsing under its own weight."
publishedAt: "2026-04-02"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Developer Tools
  - Version Control
sources:
  - title: "Why Google Stores Billions of Lines of Code in a Single Repository"
    author: "Rachel Potvin and Josh Levenberg"
    publisher: "Communications of the ACM, 2016"
    url: "https://cacm.acm.org"
---

Most engineering organizations that grow past a certain size **split** their code into many separate repositories.

A common argument: a single repository can't scale to a large company's commit volume, history size, and number of engineers touching it at once.

Google deliberately went the **other** way. For decades, it has run essentially its entire codebase (Search, Ads, Gmail, internal infrastructure, nearly everything) as **one enormous monorepo**.

Rachel Potvin and Josh Levenberg described it in a widely cited 2016 *Communications of the ACM* article, *Why Google Stores Billions of Lines of Code in a Single Repository*.

Making it work at **billions of lines of code** and **tens of thousands of engineers** needed infrastructure most companies will never build. But the reasoning is worth understanding, even at a much smaller scale.

## Piper: version control for one planet-wide repository

The repository is served by **Piper**, Google's internal version control system.

- It's distributed across data centres worldwide.
- It's backed by **Bigtable** for storage.

A conventional system like Git assumes engineers **clone** the full repository (or at least its full history) locally. At Google's monorepo size, that assumption breaks completely.

So Piper is designed around **remote access** to a centrally hosted repository, not local full clones.

**Access control is enforced per directory**, so different teams' code can carry different visibility and review requirements within the same repository.

## CitC: workspaces without the wait

**Client in the Cloud (CitC)** is the workspace layer that makes working against such a large repository practical.

Instead of checking out a local copy of the files you need, CitC gives each engineer a **workspace backed by cloud storage**:

- **Unmodified files** are represented virtually, not copied to local disk.
- Only the files you **actually edit** become real local changes.

So starting work on any part of the repository, however large, doesn't mean copying gigabytes of files you're not touching.

Your workspace is effectively **lazy**: anything you haven't changed simply resolves to the underlying repository's state.

## The trade-off: tooling investment for organization-wide benefits

Google's case for the monorepo rests on a few concrete advantages:

- **One version of the truth.** There's a single, unambiguous "current state" of every library. Teams don't drift apart, each pinned to a different revision of shared code.
- **Atomic cross-project changes.** You can rename a widely used function and update **every caller across the company** in one commit.
- **Full visibility.** Code search and large-scale refactoring tools can see the **entire** codebase, not just whichever repos a tool happens to have access to.

The trade-off: **none of this works without heavy investment in tooling**. Piper, CitC, Blaze/Bazel for builds, and large-scale automated refactoring tools all exist precisely because a naive monorepo, without that infrastructure, would grind to a halt.

## What broke as they scaled

**A laptop can't clone it.** A single Git repository of Google's size simply doesn't work as a clone on a developer's laptop.

- **Piper** is a custom version control system, with **trunk-based development** at planetary file counts.
- **CitC** gives a virtual workspace, so engineers don't wait on checking out billions of lines.

**What breaks a naive monorepo:**

- **history** size,
- **access control**,
- **build-graph** size.

Hence Blaze/Bazel, Code Search, and **presubmit** checks.

**The win and the cost.** The organizational win is **atomic refactors across products**. The cost is tooling you won't get from GitHub.com.

**Sparse checkouts** and virtual file systems are the small-company echo of this. They aren't Piper.

**Trunk contention is managed with small commits.** Merge contention on trunk is managed with **small commits** and powerful CI, not long-lived branches, which Google's model discourages.

## The same idea for a smaller team

- Use **one repo** for the product you actually ship together.
- Work **trunk-based**, with small pull requests.
- Don't build Piper.
- Use Git **sparse checkout** when the repo is merely large.
- Split only when access control, or independent release trains, demand it.

Invest in **search and CI** before investing in a custom version control system.

## What to take away

- A monorepo's benefits (one source of truth, atomic cross-cutting changes, unified code search) are real, but they only pay off with proportional investment in tooling. Don't adopt the structure without the infrastructure.
- Per-directory (or per-path) access control lets you keep one repository, while still enforcing different review and visibility policies for different parts of the code.
- Virtual, lazily materialized workspaces (CitC's approach) are worth considering whenever your repository is too big for engineers to clone comfortably.
- Atomic cross-cutting changes are a genuine productivity advantage, worth weighing against the operational simplicity of many small repositories.
- Whichever model you choose, be honest about what breaks at *your* scale. The right answer for a ten-person team and a ten-thousand-engineer company are legitimately different.
