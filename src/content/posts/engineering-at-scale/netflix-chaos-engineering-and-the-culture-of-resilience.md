---
title: "Chaos Engineering at Netflix: Breaking Things on Purpose"
slug: "netflix-chaos-engineering-and-the-culture-of-resilience"
description: "How a painful database outage pushed Netflix to build Chaos Monkey, the Simian Army, and a culture that tests failure before failure finds you."
publishedAt: "2026-05-15"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Chaos Engineering
  - Distributed Systems
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Principles of Chaos Engineering"
    publisher: "principlesofchaos.org"
trending: true
---

In 2008, corruption in Netflix's data-centre database kept **DVD shipping down for three days**.

That single incident became the founding story of one of the most influential ideas in reliability engineering.

Netflix's response wasn't just to fix the bug. It concluded that:

- a **single data centre**, and any **tightly coupled** system, would eventually fail again,
- so the only durable fix was to **migrate to a distributed cloud architecture on AWS**,
- and design **every service to survive the failure of its neighbours**.

That decision set the stage for **chaos engineering**.

## Chaos Monkey and the Simian Army

Moving to AWS solved one problem and created another.

Distributed systems fail in ways that are **hard to predict**. And engineers routinely design for the failures they can **imagine**, rather than the ones that **actually happen**.

Netflix's answer, from around 2011, was **Chaos Monkey**: a service that **randomly terminates production instances, during business hours**.

The logic was blunt:

- If losing a server at **2 p.m. on a Tuesday** can take down your service, you have a **design flaw**.
- It's better to find that flaw **on your own schedule** than during a real outage at 3 a.m.

**The Simian Army.** Chaos Monkey grew into the **"Simian Army"**, a family of tools, each targeting a different failure mode:

- **Latency Monkey** injected artificial delays, to test behaviour on a degraded network.
- **Conformity Monkey** flagged instances that didn't follow best practices.
- **Doctor Monkey** checked instance health, and removed unhealthy ones.
- **Janitor Monkey** cleaned up unused resources.
- **Security Monkey** looked for misconfigurations.

Two members scaled the idea up dramatically:

- **Chaos Gorilla** simulated losing an entire **AWS availability zone**.
- **Chaos Kong** simulated losing an entire **AWS region**.

## Regional evacuation as a rehearsed capability

Chaos Kong exercises weren't thought experiments.

Netflix built the **actual ability** to **evacuate all user traffic** out of a failing AWS region, onto healthy regions. Then it **practised** doing it **regularly**, so the runbook stayed accurate and the team stayed calm under pressure.

That's a meaningful difference from most disaster-recovery plans, which are:

- **written once**,
- reviewed occasionally,
- **rarely exercised** against real production traffic.

Netflix treated regional failover the way an airline treats **emergency drills**: rehearsed until it's **boring**.

**Failure Injection Testing (FIT).** Netflix also built **Failure Injection Testing (FIT)**, which pushed chaos down to a **finer grain** than killing whole instances.

It injected failures into **individual requests** and **specific service dependencies**. Teams could verify that one degraded downstream call led to **graceful fallback**, rather than a cascading failure across the whole request path.

## Principles, not just tools

Netflix engineers helped formalize chaos engineering as a discipline, with **published principles**:

- **Run experiments in production.** Staging rarely reproduces real traffic and topology.
- **Minimize the blast radius.**
- **Automate experiments**, so they run **continuously**, not as one-off events.
- **Build hypotheses around steady-state behaviour**, so you can measure the real impact of an injected failure.

The goal was **never** to break things randomly. It was to turn **unknown** failure modes into **known, tested**, and ideally **automatically mitigated** ones.

**The cultural payoff mattered as much as the tooling.**

Engineers who know their service will be killed at random hours build **stateless, redundant, gracefully degrading** systems **by default**. The alternative is a pager going off constantly.

Chaos engineering became less a **testing tool**, and more a **forcing function** for architectural discipline across the whole company.

## What a mid-size team can borrow

Chaos engineering at Netflix was a response to a cloud that **would fail, whether you practised or not**.

The lesson for a mid-size team isn't **Chaos Monkey on day one**. It's:

- **game days**, with a **hypothesis**, a **blast radius** and a **rollback**,
- plus the social rule that **hiding a weakness is worse than finding it**.

**Kill a replica in staging, every week, before you kill a zone in production.**

## How chaos programmes go wrong

**Theatre.** Random pod kills that always hit **stateless** services, while the **stateful database failover** is never rehearsed, because it's scary.

**Chaos without observability.** You inject latency, and **can't tell** whether the product degraded.

Borrow **golden signals**, and a **customer-visible metric**, before running the experiment.

**Chaos at the worst time.** **Automated chaos** that runs during a **real incident**, or a **peak sales window**. You need a **kill switch**, and a **calendar**.

**No consent from owners.** If the platform team can inject faults **without the service owner's consent**, you'll get **shadow workarounds**, instead of resilience.

**Copying the wrong context.** Netflix's culture worked because **failure was expected on AWS**. If your real risk is a single on-prem SAN, start by testing **backups and failovers**, not by adding a chaos tool.

**Blog posts instead of tickets.** The output of a game day should be a **ticket with an owner**, not a blog post.

**Repeat the experiments that previously failed, until they're boring.**

## What to take away

- Start small. Kill non-critical instances in staging, or a canary environment, before running experiments against full production traffic.
- Automate game days on a schedule, instead of only running them after an incident. Muscle memory fades if it isn't exercised.
- Design for graceful degradation explicitly. Know what a service does when its dependency is slow or missing. Don't discover it during an outage.
- Practise failover, don't just architect for it. An untested runbook is a hypothesis, not a capability.
- Minimize the blast radius of every experiment, so a chaos test can't itself become the outage.
