---
title: "The FLP Impossibility Result, Without the Mythology"
slug: "flp-impossibility-consensus"
description: "Fischer, Lynch, and Paterson 1985: why deterministic consensus cannot be both safe and live in a fully asynchronous network with one crash."
publishedAt: "2026-09-17"
category: "System Design"
tags:
  - System Design
  - Consensus
  - Distributed Systems
  - Theory
sources:
  - title: "Impossibility of Distributed Consensus with One Faulty Process"
    author: "Michael J. Fischer, Nancy A. Lynch, and Michael S. Paterson"
    publisher: "JACM, 1985"
    url: "https://groups.csail.mit.edu/tds/papers/Lynch/jacm85.pdf"
  - title: "Consensus in the Presence of Partial Synchrony"
    author: "Cynthia Dwork, Nancy Lynch, and Larry Stockmeyer"
    publisher: "JACM, 1988"
    url: "https://groups.csail.mit.edu/tds/papers/Lynch/jacm88.pdf"
---

Fischer, Lynch and Paterson proved a result that interviewers often shrink to "consensus is impossible". That's wrong. **FLP** says something narrower and more useful. Suppose:

- the network is **fully asynchronous**, with no limit on how long messages or processing can take;
- every server follows fixed, non-random steps;
- even **one** server might crash.

Then no protocol can **always** finish while also always agreeing correctly.

Why? In that world you can't tell a crashed server from a slow one. A protocol that waits for everyone might wait forever. A protocol that decides without waiting can be pushed, by an unlucky or hostile ordering of messages, into a state where it never quite decides.

## What the proof is really saying

The proof uses the idea of an undecided, **bivalent** state: from here, the system could still end up deciding 0 or deciding 1, depending on which messages arrive first. FLP shows that from such a state there's always a next step that keeps it undecided. So an adversary controlling message timing can keep the system on the fence forever.

Nothing incorrect ever gets decided; safety holds. The system just never finishes. What breaks is **liveness**, the guarantee of eventually making progress.

That's why every real consensus system bends the assumptions. Raft and Paxos assume network delays become reasonable **eventually**, and they use timeouts. A timeout is a guess about timing: "I haven't heard from the leader in 150 ms, so I'll assume it's dead." Dwork, Lynch and Stockmeyer made this precise with **partial synchrony**: there's some unknown time limit that eventually holds, so algorithms can wait until the network behaves.

```text
FLP world: no timeout is legal evidence of a crash
Production: election timeout is exactly that evidence, and it can be wrong
```

A wrong guess doesn't break FLP. It hurts availability: you might briefly have two leaders, or none. Raft stays safe anyway because it never commits anything without a majority, which is how it survives bad guesses.

## Other ways around it

**Randomised** consensus, starting with Ben-Or, can finish with probability 1 even in a fully asynchronous network, by using coin flips the adversary can't always predict. **Byzantine** fault models, where servers can lie, change the theorem's starting assumptions. None of this lets you ignore FLP when someone pitches a store that's "leaderless, wait-free, always available and instantly consistent" over a network with unlimited delays.

CAP is a relative, not the same theorem. FLP is about reaching **one** final decision. CAP is about serving reads and writes during a network split. You can stay available and become consistent eventually without solving consensus on every write. What you can't build in the FLP world is an exact compare-and-swap that always completes.

## Using this in a design review

Ask where the timing assumption lives:

- "Kubernetes will restart the pod." You're relying on a timeout.
- "We'll wait for all three replicas." One frozen replica means you wait forever.
- "We use CRDTs, no consensus." Check whether the product actually needed one strict order of events.

FLP isn't a reason to avoid Raft. It's a reason to treat timeouts, majorities and leader leases as the important engineering, not implementation details. The theorem says you have to accept some weakness. Real systems accept "under a bad network we might elect a leader slowly, or wrongly" so that they can decide anything at all.
