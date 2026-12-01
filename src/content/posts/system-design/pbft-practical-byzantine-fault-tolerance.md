---
title: "PBFT: Practical Byzantine Fault Tolerance When Nodes Can Lie"
slug: "pbft-practical-byzantine-fault-tolerance"
description: "Castro and Liskov's PBFT: 3f+1 replicas, three-phase agreement, and when crash-fault Raft is the wrong threat model."
publishedAt: "2026-09-18"
category: "System Design"
tags:
  - System Design
  - Consensus
  - Byzantine Fault Tolerance
  - Distributed Systems
sources:
  - title: "Practical Byzantine Fault Tolerance"
    author: "Miguel Castro and Barbara Liskov"
    publisher: "OSDI 1999"
    url: "https://pmg.csail.mit.edu/papers/osdi99.pdf"
  - title: "Practical Byzantine Fault Tolerance and Proactive Recovery"
    author: "Miguel Castro and Barbara Liskov"
    publisher: "ACM TOCS, 2002"
    url: "https://pmg.csail.mit.edu/papers/bft-tocs.pdf"
---

Most clustered databases assume a replica can **crash or freeze**, but never **lie**. Castro and Liskov's Practical Byzantine Fault Tolerance (PBFT, OSDI 1999) deals with the harder case. A faulty replica, called **Byzantine**, might tell different peers different things, replay old messages, or team up with other bad replicas, while the rest follow the rules.

The headline number: to tolerate `f` lying replicas you need **`3f+1`** replicas in total. Crash-only protocols like Paxos need only `2f+1`.

The extra third has a reason. With crashes only, any two majorities overlap in at least one honest replica that remembers what it agreed to. With liars, two majorities could overlap only in a liar, who tells each side what it wants to hear. So the groups have to be big enough that any two of them still share an honest replica after you subtract every possible liar.

## Three rounds around a primary

PBFT has one **primary** that puts requests in order:

1. A client sends a request to the primary. The primary gives it a sequence number and broadcasts a `pre-prepare`.
2. The other replicas broadcast `prepare`. Once a replica holds `2f` matching prepares plus its own, it knows the group agrees on the **order**, and it broadcasts `commit`.
3. Once a replica has `2f+1` commits, it runs the request and replies.

The client waits for `f+1` identical replies, so at least one of them must come from an honest replica.

```text
pre-prepare  →  prepare (agree on order)  →  commit (agree to execute)
view-change  →  new primary if the old one is silent or diverging
```

**View changes** are the hard part to operate. If the primary is slow or misbehaving, the other replicas collect evidence and switch to a new primary, carrying over requests that were already prepared so nothing is lost. A malicious primary that lies but stays just fast enough to avoid suspicion is harder to deal with than one that simply crashes. Timeouts creep in here too: like every practical protocol, PBFT assumes the network eventually behaves so that it can keep making progress.

## Where you'll see it

Permissioned blockchains, some certificate transparency designs, and research systems used PBFT or its relatives; the paper itself built a replicated NFS file system. Public proof-of-work and proof-of-stake chains solve a different problem: anyone can join, and fake identities must be resisted. Don't describe those as "just PBFT". Newer BFT protocols such as HotStuff reduce rounds or pipeline them, but in the classic model they still need `3f+1` replicas.

Don't put PBFT in front of a Postgres that already has a crash-tolerant primary. Byzantine protocols are for when **the people running the replicas don't trust each other**, or when a hacked server must not be able to quietly fork the data. Inside one company's network, with one team controlling access, crash-tolerant Raft plus good identity management is usually the right model. "We're BFT because we use three availability zones" mixes up independent failures with independent administrators.

## The costs

Signatures or message authentication codes on every round, extra replicas, and the complexity of view changes dominate the cost. Speculative variants speed things up when the primary is honest. Regular checkpoints and log clean-up are mandatory, or memory fills up.

If a vendor says "Byzantine fault tolerant", ask: `f` of what, `3f+1` of what, and who holds the signing keys? Castro and Liskov gave us a protocol you can actually build. They didn't give anyone a reason to skip simpler crash-tolerant tools when nobody can send two different messages to two different peers.
