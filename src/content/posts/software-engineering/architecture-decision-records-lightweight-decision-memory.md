---
title: "Architecture Decision Records: Lightweight Decision Memory"
slug: "architecture-decision-records-lightweight-decision-memory"
description: "Why undocumented architectural decisions get relitigated endlessly, and how a lightweight ADR practice preserves the reasoning without becoming bureaucratic."
publishedAt: "2026-03-02"
updatedAt: "2026-09-16"
category: "Software Engineering"
tags:
  - Software Engineering
  - Architecture
  - Documentation
  - Engineering Culture
---

Every codebase builds up decisions whose reasons outlive the memory of everyone who was in the room.

Six months later, a new engineer finds an odd architectural choice with no explanation anywhere. They have two bad options: assume it was deliberate and correct, or reopen a debate that already happened, with none of the original context to settle it. **Architecture decision records (ADRs)** exist to prevent exactly that.

## What an ADR captures

An ADR isn't a design document. It's much smaller and narrower. It records **one decision**:

- the context that made the decision necessary,
- the options that were considered,
- the reasoning for the choice,

all written down *when the decision is made*, not pieced together later.

```markdown
# ADR-014: Use PostgreSQL row-level security for tenant isolation

## Status
Accepted

## Context
Multi-tenant data currently relies on application-layer WHERE
clauses to filter by tenant_id. A missing filter in any query
path is a full cross-tenant data leak with no defense in depth.

## Decision
Enforce tenant isolation at the database layer using PostgreSQL
row-level security policies, in addition to existing application
filters.

## Consequences
- Cross-tenant leaks require both an app bug and an RLS
  misconfiguration, not just one mistake.
- Adds a policy layer that must be kept in sync with schema
  changes; requires new migration review checklist item.
- Slight query planning overhead, measured at ~3% in load testing.
```

**The Status field matters more than it looks.** When a decision is later replaced, keep it in the record, with a link to whatever replaced it. Don't delete it.

The history of "we tried this, and here's why we moved away" is often more valuable than the current decision. It stops someone who wasn't there from proposing and debating the same alternative all over again.

## Don't skip the Consequences section

It's easy to write the decision and the reasoning, then stop. But the **Consequences** section is what makes an ADR useful later. It says:

- what the decision costs,
- what it limits in the future,
- what new discipline it requires.

A decision made under certain constraints two years ago may stop making sense once those constraints change. A good Consequences section lets a future reader spot that quickly, instead of having to reverse-engineer the original trade-off.

## Keep it light enough to survive

ADRs fail when they become a heavy approval gate. If every decision needs a committee's sign-off first, a lightweight memory tool becomes a bottleneck. And teams route around bottlenecks by making decisions without writing them down at all.

The practice works best as **documentation of decisions people are already making**: written by whoever makes the call, and reviewed the same way a code change is. Not as a hurdle that must be cleared before deciding.

Not every decision needs a record. Write one when the decision:

- would be expensive to reverse,
- affects several teams, or
- is likely to be questioned later by someone who wasn't there.

Routine implementation choices don't need one. A change to how services talk to each other, how data is partitioned, or what consistency an API guarantees usually does.

## Where they live matters

Keep ADRs **in the same repository as the code** they're about, versioned with it. A separate wiki drifts out of sync and eventually stops being updated.

A numbered, date-ordered log in a `docs/adr/` folder, searchable and linkable from code comments and pull requests, keeps the history exactly where people already look: during code review, during an incident, during a redesign.

## A real way this goes wrong

- ADRs are written after the fact, as long essays, and the options that were rejected are missing. A later team repeats the whole debate.
- Another team writes an ADR for every variable name.

The root mistake is getting the weight wrong. Keep it to one page: context, decision, consequences. Store it next to the code. Skip choices that are easy to reverse.

## When not to write an ADR

- A one-line change you can easily revert doesn't need one.
- ADRs don't replace talking to the people who were in the room, so record who was involved.
- Don't write an ADR to avoid having a meeting.

Write one when the next team will want to know *why*.
