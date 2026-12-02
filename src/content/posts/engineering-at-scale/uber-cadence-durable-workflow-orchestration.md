---
title: "Cadence: Writing Workflow Code as If Failures Never Happen"
slug: "uber-cadence-durable-workflow-orchestration"
description: "How Uber's Cadence engine lets developers write long-running workflow logic as plain code while the platform handles retries and state durably."
publishedAt: "2026-03-24"
updatedAt: "2026-09-16"
category: "Uber"
tags:
  - Engineering at Scale
  - Uber
  - Workflow Orchestration
  - Distributed Systems
sources:
  - title: "Cadence – Uber Engineering's Workflow Orchestration Solution"
    publisher: "Uber Engineering Blog"
    url: "https://www.uber.com/blog/engineering/"
---

**Long-running business processes are miserable to code correctly by hand.**

Think of:

- a **trip lifecycle**,
- a **driver onboarding** flow,
- a multi-step **background check**.

Each one involves:

- calling **several services**,
- **waiting** on external responses that might take **seconds or days**,
- handling **partial failures** at any step,
- **resuming correctly** if the machine running the process **crashes and restarts** halfway through.

**The naive approach:** a hand-coded **state machine**, with a **database table** tracking the "current step", plus **retry logic** sprinkled through every step.

It **works**. But it's **tedious** and **error-prone**, and every team ends up reinventing a **slightly different, slightly buggy** version of the same pattern.

Uber built **Cadence** to give developers a better abstraction:

- write the workflow as **ordinary-looking code**,
- let the platform **guarantee it runs durably**, whatever fails.

## Fault-oblivious code, on purpose

Cadence's central promise: workflow code can be written **as if failures don't happen**. Normal sequential logic, normal function calls, normal loops and conditionals.

**The engine handles the hard part:**

- It **persists the workflow's execution state** as it progresses.
- If the worker running the workflow **crashes**, **another worker** picks up **exactly where it left off**.
- It does so **without replaying side effects** that already completed.

**Activities.** The individual steps that do real **external calls and side effects** are called **activities**.

Cadence separately manages their **retries**, **timeouts** and **failure handling**, according to policies the developer **configures**. Nobody hand-writes retry loops around every external call.

**Workflow engine versus task queue.** This "**fault-oblivious stateful code**" model is what separates a **workflow orchestration engine** from a plain **task queue**.

- A **task queue** runs **discrete jobs**.
- Cadence tracks the **entire execution history** of a multi-step workflow (which can run for **hours, days or longer**) as a **durable, replayable log**.

So the workflow's state **survives worker crashes, deployments and infrastructure failures**, without the developer designing for those cases in the business logic.

## Real Uber use cases, not a demo

Cadence wasn't built as a generic showcase. It grew out of **concrete needs** inside Uber, orchestrating processes like:

- a trip's **full lifecycle**, from request to completion and payment,
- **driver background checks** and **onboarding** steps that span **external verification services** with unpredictable response times,
- other multi-step processes that had to be **correct** and **observable**.

With a **shared engine**, teams didn't each have to solve **durability, retries and state tracking** for their own long-running process. It's the same consolidation motive as platforms like **Michelangelo**.

## Open source, and a fork that became a company

Uber **open-sourced** Cadence, and other companies with similar durable-workflow problems adopted it.

Notably, several of Cadence's **original engineers** later left Uber and founded **Temporal**.

- Temporal shares Cadence's **core architecture and philosophy**.
- It was developed **independently**, as its own open-source project and company.

So the durable-workflow idea Cadence pioneered now has **two actively maintained lineages**, both tracing back to the same original design.

## How durable workflows go wrong

Cadence (and Temporal) **persist workflow history**, so a trip's long-running steps can **survive process death**.

**Non-deterministic workflow code.** A workflow that does **non-deterministic work** in the **replay path** (calling `random()` or `now()`), then **breaks on recovery**.

A mid-size version:

- **activities** for all **I/O**,
- **deterministic** workflow code,
- **versioning** whenever you change how history is interpreted.

**Huge histories.** **Huge histories** from a loop that never yields, so **replay is slow**, and you **miss deadlines**. **Heartbeat long activities.**

**State you can't query.** Using workflows as a **database of business state** you can only look up **by ID**.

Operations then **can't answer** "**which trips are stuck in awaiting_driver?**" **Export status** to a **queryable store**.

**Hot workflow types.** At Uber's scale, workflow load has to be **sharded**. A **hot workflow type** can drown a shared task list. **Split the task queues.**

**Tests that hide clock bugs.** **Time-skipping in tests** hides production **clock bugs**. Also test **real timers**, with short timeouts.

**Too fine-grained.** **Don't start a workflow per GPS tick.** Cadence is for processes lasting **minutes to days**. If your flow takes **50 ms**, a **function call** is enough.

**Poison payloads.** **Poison payloads** that fail an activity **forever** need a **human path**.

**Borrow:** durable execution for the **few flows that genuinely outlive a deploy**.

**Avoid:** wrapping **every endpoint** in a workflow because a blog post made it look clean.

## What to take away

- If several teams are hand-rolling similar state-machine-plus-retry logic for long-running processes, that's a strong signal for a shared workflow orchestration layer.
- Separate workflow logic (the sequence of steps) from activity execution (side effects and external calls). It makes retry and failure policy far easier to reason about.
- Durable execution state, not just durable data, is what lets a long-running process survive a crash mid-flight.
- Open-sourced infrastructure can outlive the team that built it. Design it to be understandable and maintainable by people who weren't in the original room.
