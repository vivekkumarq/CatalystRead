---
title: "Rewriting the Slack Desktop Client for a Multi-Workspace World"
slug: "slack-desktop-client-rewrite-multi-workspace"
description: "How Slack rebuilt its Electron desktop app's architecture to support switching between many workspaces without the memory and performance problems piling up."
publishedAt: "2025-08-08"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Desktop Applications
  - Electron
---

Slack's desktop app is built on **Electron**.

That let the team ship a **cross-platform** client from a **shared web codebase**, instead of maintaining separate native apps for macOS, Windows and Linux.

That choice paid off early. But usage patterns evolved.

Users increasingly belonged to, and actively switched between, **many workspaces**. Sometimes **dozens**: consultants, open-source maintainers, people at large multi-team organizations.

And the app's original architecture started to **strain**:

- Each workspace ran as its **own fairly independent instance** inside the app.
- So **memory use grew roughly linearly** with the number of workspaces open.
- **Switching** between workspaces carried real, **user-visible** overhead.

## The cost of treating each workspace as its own world

In the original architecture, much of what a workspace needed was **duplicated per workspace**, instead of shared:

- its own **rendering context**,
- its own copies of **shared UI components**,
- its own **in-memory caches** of channel and message data.

**For a handful of workspaces**, that was a manageable, if wasteful, trade-off.

**For power users with many workspaces**, the combined memory footprint became a genuine performance problem. It showed up exactly the way users notice most:

- the app **feeling sluggish**,
- **slow** workspace switches,
- resource use **creeping up** over a long working day.

## Sharing infrastructure across workspaces

Slack's rework focused on separating what **genuinely needed to be workspace-specific** from what could be **shared** across every open workspace.

**Shared once, across the whole app:**

- the core **application shell**,
- shared **UI chrome**,
- common **rendering machinery**.

**Kept strictly isolated, per workspace:**

- the actual **channel and message data**,
- **notification** state,
- **presence** for that workspace's members.

That way, **one workspace's data never leaks into another's view**.

```
before: [workspace A: full stack] [workspace B: full stack] [workspace C: full stack]
after:  [shared app shell / rendering infra]
              |         |         |
        [workspace A]  [workspace B]  [workspace C]  (workspace-specific state only)
```

**A familiar pattern, carefully executed.** It's a familiar pattern in application architecture: separating what's genuinely **per-tenant** from what's **shared platform infrastructure**.

But doing it inside an existing, shipping Electron app, with **millions** of active users, meant working **incrementally**, and validating along the way that **no workspace's data or behaviour leaked** into another's.

A bug in that isolation would be a serious **cross-tenant data problem**, not just a performance regression.

## Measuring what actually mattered to users

Part of the effort was building better **internal tooling and metrics**, to see what desktop performance actually looked like for **real users**, with **real workspace counts**.

Synthetic benchmarks, with one or two workspaces, didn't represent how heavy users actually worked.

They needed to measure, against **real usage distributions**:

- **startup time**,
- **memory footprint** as the workspace count grows,
- **latency** of switching between workspaces.

The whole point was improving the experience for **exactly** the users whose workflows had outgrown the original design.

## How client rewrites go wrong

Slack's desktop rewrite had to make **multi-workspace** real: **one process, many tenants**, independent connections, and memory that doesn't grow with the number of unread channels.

A mid-size version: **isolate tenant state in the client as strictly as on the server**. A bug that writes workspace A's **token** into workspace B's store is an **incident**, not a UI glitch.

**Cache keys by origin, not workspace.** A **shared Electron or webview cache** that keys localStorage by **origin only**, not by **workspace ID**.

**Profiling the wrong tenant.** Performance work that ships a beautiful empty state, then **janks** when a customer has **40k channels**.

Profile on a fixture that looks like your **worst enterprise tenant**.

**Split-brain protocols.** **Rolling out a rewrite while the old client** still emits a **different event protocol**.

- The server must **speak both**.
- A feature flag that flips **too fast** strands users on **split-brain unread counts**.

Borrow a **protocol version**, and a **minimum supported client**.

**Duplicate connections after sleep.** **Laptop sleep and wake** produce **duplicate connections**. The server should treat **session replacement** as normal.

**Memory leaks become churn.** **Memory leaks** in long-lived desktop apps become "Slack is a hog" on social media, and then a **churn** event.

Budget an **on-call for client performance**, not just the API.

**Even if you're not Slack-sized**, borrow **workspace-scoped storage**, and a **reconnect backoff** that doesn't thundering-herd your own API.

## What to take away

- When a per-tenant (per-workspace, per-account) architecture starts costing you linearly in memory or startup time, separate what's genuinely tenant-specific from what can be shared platform infrastructure.
- Electron and similar cross-platform frameworks are a legitimate way to ship fast across platforms, but their resource model needs deliberate architecture as usage patterns diversify.
- Isolate tenant-specific state carefully when consolidating shared infrastructure. A performance optimization that leaks one tenant's data into another's view is far worse than the problem it was meant to fix.
- Benchmark against your real heavy-usage distribution, not a light synthetic case. The users most affected by a scaling problem are exactly the ones a small benchmark misses.
