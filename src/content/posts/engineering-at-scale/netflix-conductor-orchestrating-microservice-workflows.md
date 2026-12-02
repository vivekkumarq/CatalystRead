---
title: "Conductor: Making Microservice Workflows Visible Instead of Implicit"
slug: "netflix-conductor-orchestrating-microservice-workflows"
description: "Why Netflix built Conductor, a workflow orchestration engine, to replace scattered state machines buried inside individual microservices."
publishedAt: "2025-12-28"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Microservices
  - Workflow Orchestration
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Conductor"
    publisher: "Netflix Open Source"
    url: "https://netflix.github.io"
---

Some processes don't happen in one service call:

- **onboarding** a new piece of content,
- **transcoding and packaging** a video asset,
- running a complex **studio production** workflow.

They're **multi-step sequences** that:

- span **many microservices**,
- take anywhere from **seconds to days** to complete,
- must **survive individual step failures** without losing track of where they are.

Before **Conductor**, that orchestration logic tended to live **inside whichever service** happened to kick off the process.

It was implemented as ad hoc **state machines**, **retry loops** and **status flags**, scattered across the codebase.

Netflix's content and studio engineering teams, dealing with exactly these long-running, many-step processes, built Conductor to **pull that logic out** into a **dedicated, visible orchestration layer**.

## Workflows as data, not buried code

Conductor's central idea: define workflows **declaratively**, as JSON documents, instead of as imperative code embedded in a triggering service.

A workflow document describes:

- a sequence (or a directed graph) of **tasks**,
- their **dependencies**,
- **retry** policies,
- **timeout** behaviour.

For example, a definition can say explicitly:

1. Run task A.
2. Then run B and C **in parallel**.
3. Run D once **both** finish.
4. **Retry** D up to three times on failure.
5. **Time out** the whole workflow after a set duration.

That declarative structure means the orchestration logic is **inspectable and versionable on its own**, separate from the business logic of the individual tasks.

```json
{
  "name": "encode_and_publish",
  "tasks": [
    { "name": "validate_source", "type": "SIMPLE" },
    { "name": "transcode", "type": "SIMPLE" },
    { "name": "publish_to_cdn", "type": "SIMPLE" }
  ]
}
```

**Workers do the actual work.** Individual tasks are executed by **workers**: ordinary services that:

1. **poll** Conductor for work matching a task type,
2. **execute** it,
3. **report** the result back.

**Conductor itself doesn't run the task logic.** It:

- **tracks state**,
- **decides what runs next**,
- handles **retries** and **timeouts**,
- exposes the **current status** of every in-flight workflow.

That kept **task implementation** fully owned by the teams that understood the domain, while giving Netflix a **central, queryable view** of every long-running process across the company.

## Visibility is the real payoff

The practical win wasn't just correctness. Hand-rolled state machines can be made correct too, with enough effort.

**The win was visibility.**

- **Before Conductor**, answering "where is this specific piece of content in its processing pipeline right now?" often meant **grepping logs**, or querying service-specific databases with **undocumented schemas**.
- **With workflows centralized**, it became a straightforward **status lookup**.

Stuck or failed workflows became something operators could **see**, and often **retry or restart directly**. They no longer needed an engineer who knew that particular service's internal state machine.

That mattered enormously for the processes Conductor was built for: content and studio workflows that **span days**, and involve **human review** steps. "Is this stuck, and where?" comes up constantly, and used to require tribal knowledge to answer.

## How workflow engines go wrong

Conductor-style orchestration looks like a flowchart for encoding, billing or notifications.

**Business logic creeping into the orchestrator.** Putting **business logic** in the orchestrator, until nobody can test a payment path without standing up the whole DAG.

A mid-size version:

- use workflows for **long-running, retryable** steps, with **explicit compensation**,
- keep the **rules in the services**.

If a flow is three HTTP calls with no human wait, **a function with retries** is enough.

**Stuck workflows and double work.** A worker **dies after processing, but before acknowledging**. The task retries, and you **double-charge**, or **double-encode**.

**Idempotency keys on workers are mandatory.**

**Versioning mid-flight.** A running instance started on definition **v3**, while you deployed **v4**, which **renamed a task**. That instance can **never complete**.

Borrow **version pinning per execution**.

**The dashboard becomes a second pager.** Thousands of failed tasks, nobody triaging them.

Alert on the **age of the oldest incomplete workflow** by type, not just on worker CPU.

**Workflows as a ledger.** **Conductor isn't a ledger.** Don't store money movement **only** as workflow state.

**Uncompensable side effects.** Side effects that **can't be compensated** need a **human queue**.

**Starting too big.** Mid-size teams should start with a **managed workflow service**, or even a **transactional outbox plus a queue**, and graduate to something like Conductor when the graph of waits and retries is too messy for code.

## What to take away

- Pull multi-step orchestration logic out of individual services, into a dedicated, visible layer, instead of letting it pile up as ad hoc state machines.
- Define workflows declaratively, so they're inspectable, versionable and reviewable independently of the tasks they coordinate.
- Separate "what runs next" (orchestration) from "how a task executes" (the worker), so teams keep ownership of their own task logic.
- Prioritize operational visibility for long-running processes. Being able to answer "where is this stuck?" quickly is worth real engineering investment.
- Make retries, timeouts and failure handling workflow-level configuration, not something every task reimplements.
