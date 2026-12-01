---
title: "Paxos Made Simple: What Lamport Actually Asks You to Implement"
slug: "paxos-made-simple-lamport"
description: "A working engineer's reading of Lamport's 2001 note: prepare/accept, majority quorums, and why Multi-Paxos still leaks into every consensus library."
publishedAt: "2026-08-13"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Consensus
  - Paxos
sources:
  - title: "Paxos Made Simple"
    author: "Leslie Lamport"
    publisher: "ACM SIGACT News, 2001"
    url: "https://lamport.azurewebsites.net/pubs/paxos-simple.pdf"
  - title: "The Part-Time Parliament"
    author: "Leslie Lamport"
    publisher: "ACM TOCS, 1998"
    url: "https://lamport.azurewebsites.net/pubs/lamport-paxos.pdf"
---

Leslie Lamport's "Paxos Made Simple" is only fourteen pages, yet people still mention it in design reviews as if it were a lucky charm. The paper doesn't give you a database. It describes how a group of servers can agree on **one value**, even if some of them crash and messages arrive late, as long as a majority stays reachable for long enough.

If you remember just that sentence, you already understand more than a slide that says "we use Paxos".

## Roles, not machines

The paper talks about three **roles**:

- **Proposers** suggest a value.
- **Acceptors** vote on it.
- **Learners** find out what was chosen.

Usually one server process plays all three. Mixing up roles with "our three servers" is how people invent shortcuts that aren't allowed. The safety of the whole thing lives in what each acceptor saves to disk: the highest ballot number it has promised to respect, and the highest-numbered proposal it has accepted.

A proposal is a pair `(n, v)`: a ballot number and a value. Ballot numbers must never repeat across proposers, so implementations usually build the server's id into the number. Then two leaders can never pick the same one.

## Two phases and one golden rule

**Phase 1 (prepare).** The proposer sends `prepare(n)` to a majority of acceptors. Each acceptor that hasn't already promised a higher number replies with the highest-numbered proposal it has accepted so far, if any, and promises to ignore anything lower than `n`.

Once a majority replies, the proposer has to choose a value. Here's the golden rule: if any reply included an accepted proposal, it **must** propose the value from the highest-numbered one. Only if no one had accepted anything may it use its own value, like the client's command.

**Phase 2 (accept).** The proposer sends `accept(n, v)` to a majority. Acceptors that are still honouring `n` record `(n, v)`. Once a majority has accepted it, `v` is **chosen**. Learners find out from a designated learner, from extra broadcasts, or from later messages.

That "reuse the highest accepted value" rule is what keeps everything safe. It's also why a proposer that comes back after a network glitch can't just push its own write: another value might already be chosen, sitting on a majority it hasn't heard from yet.

```text
Acceptor A: promised=5, accepted=(4, "x=1")
Acceptor B: promised=5, accepted=none
Acceptor C: promised=3, accepted=(2, "x=0")

Proposer with n=6 hears A and B: must propose v="x=1"
```

## From one value to a whole log

Real systems need to agree on a sequence of commands, not one value. **Multi-Paxos** runs the algorithm once for each position in a log, with a stable leader that skips Phase 1 once it has an established high ballot.

After a failover, the new leader must run Phase 1 again, because it doesn't know which log positions already have chosen values. If you've worked with etcd, you'll recognise this; Raft is often described as Paxos with a clearer story about leaders, and its log is the same kind of thing.

The short paper leaves out a lot that real systems need: how to save acceptor state so a crash doesn't make it lie, how to clean up old log entries, how to add or remove servers, and how to serve reads that are guaranteed up to date. Disks that report "saved" before data is really saved, or learners that act before a majority has accepted, aren't Paxos with extra features. They're a different, broken protocol using the same words.

## Failures you'll actually be paged for

- **Duelling proposers.** If proposers bump their ballot on every timeout, they keep cancelling each other's work and nothing gets decided. That's called a livelock. Random backoff isn't optional.
- **A "majority" all in one rack.** The protocol is still correct, but when that rack loses power the service is down.
- **Slow learners.** Applying the decisions can lag behind, which looks like "consensus is slow" when agreement is fine and applying is the bottleneck.

If a design can't point to majority quorums, promises saved to disk, and the value-selection rule, it isn't Paxos. It's hope with extra network calls.

Read the core rule once, then read your write-ahead log code. The paper is short because the contract is small; everything else is the product you build around it.
