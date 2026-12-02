---
title: "The Strangler Fig Pattern for Legacy Replacement"
slug: "the-strangler-fig-pattern-for-legacy-replacement"
description: "How the strangler fig pattern lets you replace a legacy system incrementally behind a routing layer, avoiding the failure modes of a big-bang rewrite."
publishedAt: "2026-05-11"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Architecture
  - Legacy Systems
  - Migration
---

Full rewrites of legacy systems have a well-earned reputation for failing, and the story is depressingly consistent:

1. The team spends a year building a replacement on the side.
2. Meanwhile, the legacy system keeps changing underneath them.
3. The rewrite's scope keeps growing to keep up.
4. The cutover date keeps slipping.
5. Eventually the project is cancelled with nothing shipped. Or it ships, and breaks in unexpected ways, because nobody ever fully understood how the old system really behaved.

The **strangler fig pattern** exists to avoid exactly that. It's named after a vine that grows around a host tree and gradually replaces it.

## Route first, rewrite later

Start by putting a **routing layer** in front of the legacy system. That could be a proxy, an API gateway or a facade. At first, every request just passes straight through to the old system, unchanged.

Nothing about the legacy system's behaviour changes on day one. The routing layer is pure infrastructure. Its only job is to make it possible, later, to redirect individual pieces of functionality without anyone downstream noticing.

```
Before:  Client → Legacy System

Step 1:  Client → Router → Legacy System

Step N:  Client → Router → New Service (orders)
                        → New Service (users)
                        → Legacy System (everything else)
```

Once the router exists, you migrate **one capability at a time**:

1. Pick a well-bounded piece of functionality.
2. Build its replacement.
3. Switch the router to send just that traffic to the new version.

Everything else keeps flowing to the legacy system exactly as before.

## Why small steps beat one big bang

**Each piece is independent.** It can be tested, deployed and reversed on its own. If the new version of one capability has a problem, the router switches just that capability back to the legacy path, without touching anything already migrated or still waiting. That keeps the blast radius of each step small enough for a team to understand, check and roll back with confidence.

**You deliver value continuously.** A big-bang rewrite delivers nothing until it delivers everything. A strangler fig migration ships a working improvement into production with every piece you cut over. That matters enormously for keeping the organization patient, and funding it, through a migration that might take a year or more.

## Where teams get it wrong

**Picking the wrong first slice.** It's tempting to start with the most tangled, risky part of the legacy system, because it causes the most pain. That tends to recreate the long, high-stakes project the pattern was meant to avoid.

Start instead with a smaller, well-understood, lower-risk capability. That builds confidence in the router and in your process, so you tackle the hardest piece later, with lessons already learned.

**Treating the router as throwaway.** It needs real investment, not a quick hack to unblock the first migration. It has to:

- handle partial failures gracefully,
- shift traffic gradually, not all at once,
- give enough visibility to spot the new version behaving differently from the old one, before that difference reaches every user.

Treat the router as disposable, and you undermine the whole idea of migrating safely, step by step.

## Knowing when it's done

The pattern's name implies an ending: the legacy system, gradually stripped of its work, eventually has nothing left to do.

In practice, set an explicit target for what "done" means. If a sliver of legacy functionality remains, make keeping it a deliberate, documented decision, not cleanup that's postponed forever. Otherwise even a well-run migration can stall in a permanent half-finished state, carrying the maintenance cost of *two* systems instead of the benefit of either.

## A real way this goes wrong

- A strangler proxy is added, but never routes more than 2% of traffic. Both systems keep growing.
- The app writes to both the old and new systems, and the two drift apart. A customer sees an old balance.
- There's no kill date for the legacy path.

The root mistake is using the pattern without measuring the strangling. Route by a clear dimension (for example, by feature or customer group), compare the outputs of old and new, and actually delete the old path.

## When it's the wrong tool

- For a 2,000-line app, just rewrite it. A week is fine.
- A big-bang rewrite is wrong for a core ledger. But the strangler pattern is also wrong if you can't put a proxy in front of the system.

Use it when you can intercept traffic and replace the system piece by piece. And budget for the boring costs it brings (running two systems at once, extra latency, keeping data in sync) up front, in the design doc.
