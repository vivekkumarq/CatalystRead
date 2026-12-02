---
title: "Why Amazon Turned to TLA+ to Find Bugs Before They Shipped"
slug: "amazon-formal-methods-tla-plus-distributed-systems"
description: "How AWS engineering teams adopted Leslie Lamport's TLA+ specification language to catch distributed-systems bugs that testing alone couldn't find."
publishedAt: "2026-02-09"
updatedAt: "2026-09-16"
category: "Amazon"
tags:
  - Engineering at Scale
  - Amazon
  - Distributed Systems
  - Formal Methods
sources:
  - title: "How Amazon Web Services Uses Formal Methods"
    author: "Chris Newcombe et al."
    publisher: "Communications of the ACM, 2015"
---

Distributed-systems bugs have an irritating habit. The ones that really hurt you are rarely in the code paths anyone thought to test.

They live in the **interleavings**:

- a node failing at exactly the wrong moment during a leader election,
- a message arriving out of order during a rare retry,
- two supposedly independent failures overlapping in a way no design review considered.

Testing and code review, however disciplined, **sample** the space of possible executions. They don't cover it exhaustively.

For a subtle enough concurrency bug, the specific interleaving that triggers it may never come up in testing, then appear in production, at a scale and frequency that make it expensive.

## A specification language, not a programming language

AWS teams, starting with groups working on systems like DynamoDB, S3 and EBS's underlying protocols, began using **TLA+** to close this gap. It's a formal specification language created by Leslie Lamport.

TLA+ isn't a programming language. You don't run a TLA+ specification the way you run code.

It's a language for describing precisely:

- what states a system can be in,
- which transitions between them are allowed,

at a level well above implementation detail. That lets a design's real logical behaviour be **checked mechanically**, instead of only reasoned about informally in a design document or at a whiteboard.

The checking is done by the **TLC model checker**. It explores every reachable state of a TLA+ specification, for a bounded setup (say, a small number of nodes), and verifies whether an **invariant** the designer expects to always hold really does hold in every one of them.

When TLC finds a violation, it produces a concrete **counterexample trace**: the exact sequence of steps that breaks the invariant. That's enormously more useful than "we suspect there might be a race condition in here somewhere".

## Bugs found before any implementation existed

AWS engineers described the value in a 2015 *Communications of the ACM* article (authors included Chris Newcombe). They caught serious **design-level** bugs during the specification phase: before implementation, and long before those bugs could have caused an outage.

Several were the subtle, rare-interleaving bugs distributed systems are notorious for. They looked correct under normal operation, and were only wrong under one specific, hard-to-reproduce sequence of failures and concurrent operations.

That's exactly the category testing tends to miss, and code review tends to wave through, because the logic looks reasonable locally.

## Saved for the parts that need it

AWS never applied TLA+ to everything. Writing and checking a formal specification has a real upfront cost. Most application code doesn't have the subtle, concurrent state-machine behaviour that makes formal verification worth it.

It's reserved for the genuinely gnarly cases:

- core replication protocols,
- consensus algorithms,
- other infrastructure where a subtle bug could mean **silent data loss**, or a correctness violation across a whole fleet.

There, the cost of the bug reaching production far outweighs the cost of specifying and checking the design first.

## What formal verification changes about design review

The deeper shift wasn't just finding bugs. It moved design review from:

- "does this sound right to experienced engineers reading it?"

to:

- "can we mechanically prove this invariant holds in every reachable state?"

Those are different bars. For systems where getting it wrong is catastrophic and expensive to fix afterwards, the second bar is worth the extra upfront investment.

## What broke as they scaled

**Models explode too.** Implementation tests explode combinatorially, and so do TLA+ models if you leave in too much detail.

AWS's 2015 article is explicit that the win comes from specifying **protocols** (replication, leases, failover), not modelling every Java class. Teams that tried to "verify the whole service" drowned in state space. TLC wouldn't finish, so they either shrank the model into irrelevance, or abandoned it.

The real skill is **abstraction**: a few nodes, a few concurrent operations, and invariants that actually matter, like "no split brain" and "no acknowledged write is ever lost".

**Specs drift.** A TLA+ document that isn't updated when the protocol changes is false comfort, just like an outdated runbook. Amazon's reported practice was to keep specs next to the design of the high-stakes core, and to use counterexamples as regression tests for the *design*, not as a substitute for unit tests of the code.

**Expertise is scarce.** If only one engineer can read the spec, the next protocol change ships unchecked. The article's authors argued for training more engineers in specification, not building a priesthood. Formal methods that can't survive a change of ownership don't survive.

## The same idea for a smaller team

For any lock, lease, or "exactly one primary" protocol:

1. Write the states and messages as a page of prose.
2. If the interleavings scare you, write it in PlusCal or TLA+.
3. Check two nodes and a crash.

You can get a surprising share of AWS's benefit from a pencil-and-paper invariant ("a write is never visible until N replicas acknowledge it"), plus a brutal chaos test.

Bring in TLC once you've lost data or had a split brain, or when you're about to, and you know it.

## What to take away

- Save formal specification for your genuinely high-stakes, subtly concurrent components. Not everything needs it, but some things benefit enormously.
- A model checker that gives you a concrete counterexample trace is far more useful for debugging a design than a vague suspicion that "there might be a race here".
- Specify intended behaviour precisely before implementing it, when a subtle bug reaching production would be severe.
- Treat design review as a chance to check invariants mechanically wherever you can, not just to sanity-check the design by reading it.
