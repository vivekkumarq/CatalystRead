---
title: "The CAP Theorem: What It Actually Says, and What Teams Pretend It Says"
slug: "cap-theorem-what-it-actually-says"
description: "Brewer's conjecture, Gilbert and Lynch's proof, and why 'we picked AP' is usually a slogan rather than a design."
publishedAt: "2026-07-11"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Consistency
  - Databases
sources:
  - title: "Brewer's Conjecture and the Feasibility of Consistent, Available, Partition-Tolerant Web Services"
    author: "Seth Gilbert and Nancy Lynch"
    publisher: "ACM SIGACT News, 2002"
    url: "https://dl.acm.org/doi/10.1145/564585.564601"
  - title: "CAP Twelve Years Later: How the 'Rules' Have Changed"
    author: "Eric Brewer"
    publisher: "IEEE Computer, 2012"
    url: "https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/"
---

CAP gets quoted in every backend interview and is usually quoted wrong. It does not say "pick any two of three, forever". What it actually says is narrower: when the network between your servers breaks (a **partition**), a system that keeps one exact copy of the data can't also promise to answer every request. Gilbert and Lynch proved this in 2002 for a precise model, building on Eric Brewer's earlier conjecture.

```flow
{
 "title": "A network split forces a choice",
 "nodes": {
  "u1": "👩 Mumbai user@0,12",
  "u2": "🧑 Delhi user@0,88",
  "a": "🗄️ Replica A@60,12",
  "b": "🗄️ Replica B@60,88"
 },
 "steps": [
  {
   "t": "Normal day",
   "s": "Two replicas copy every write to each other. Both users see the same balance.",
   "add": "a b a-b",
   "go": [
    [
     "u1>a: balance?",
     "u2>b: balance?"
    ],
    [
     "a>u1: ₹1,000",
     "b>u2: ₹1,000"
    ]
   ]
  },
  {
   "t": "The link breaks",
   "tag": "problem",
   "s": "The network between the two data centres fails. Each replica is fine but can't reach the other. That's a **partition**.",
   "cut": "a-b",
   "note": {
    "a": "!can't reach B",
    "b": "!can't reach A"
   }
  },
  {
   "t": "A write arrives",
   "s": "The Mumbai user withdraws ₹400 on replica A. B can't hear about it.",
   "go": [
    [
     "u1>a: withdraw ₹400"
    ]
   ],
   "note": {
    "a": "₹600"
   }
  },
  {
   "t": "Choice 1: stay consistent",
   "tag": "idea",
   "s": "B refuses to answer until it can sync. Correct, but the Delhi user gets an error. That's choosing **C**.",
   "go": [
    [
     "u2>b: balance?"
    ],
    [
     "b>u2!: try later"
    ]
   ]
  },
  {
   "t": "Choice 2: stay available",
   "tag": "idea",
   "s": "Or B answers with what it has: ₹1,000, which is now stale. That's choosing **A**. Banks pick C; a like counter can pick A.",
   "go": [
    [
     "u2>b: balance?"
    ],
    [
     "b>u2: ₹1,000 (stale)"
    ]
   ],
   "k": "CAP only bites during a partition. Then you pick: refuse, or answer with possibly old data."
  }
 ]
}
```

When the network is healthy, you can have consistency and availability together. CAP is only about what happens during the split. That one condition is the part most slogans leave out.

## What the three letters mean

- **Consistency** here means something strict: every read sees the latest write, as if there were just one copy of the data. The formal name is linearizability.
- **Availability** means every working server answers every request eventually. It isn't allowed to say "I'm not the leader, try again later" forever.
- **Partition tolerance** means the system keeps running even when messages between servers are lost or delayed.

On a real network you can't opt out of partitions. Cables get cut and packets get delayed. So the real choice during a split is: refuse some requests to keep the data correct, or keep answering and risk stale or conflicting data.

```text
Partition:  East cannot talk to West

CP-shaped:  East is leader, West returns errors or redirects
AP-shaped:  both sides accept writes, repair later (version vectors, CRDTs, last-write-wins)
```

Amazon's Dynamo chose availability for shopping carts. An item briefly appearing twice is better than a customer being unable to add to their cart, and two versions of a cart can be merged later. Google's Spanner chose consistency for money-like data and built special clock hardware (TrueTime) to make that affordable across data centres. Both are reasonable choices. Neither was forced on them by "the CAP theorem".

## The other 99% of the time: PACELC

Daniel Abadi added a useful follow-up called PACELC. When there's a **P**artition you choose **A** or **C**; **E**lse, in normal times, you choose **L**atency or **C**onsistency. A read that waits for a majority of replicas to agree is slower than reading the nearest copy.

That second trade-off is the one you actually face every day. Partitions are rare; a few extra milliseconds on every read are not. Teams that say "we're AP" often really mean "we read from the nearest replica", which is a latency decision, not a partition one.

## Using CAP properly in a design review

Be specific about three things:

- **Which operation?** Showing a profile and debiting a wallet are very different.
- **Which failure?** "This data centre is unreachable for two minutes" is a partition. "This server is slow" is not.
- **What does the user see?** "A follower count that's up to 5 seconds old" is a small, bounded relaxation. "Two people on opposite sides of the split both got the same username" is a conflict you'll be cleaning up through support tickets.

If you can't say how conflicts get resolved (merged, rolled back, fixed by a human, or impossible because the data never changes), you haven't really chosen AP. You've just left the behaviour undefined.

Brewer's own 2012 look back is worth reading after the original proof. He spends most of it softening the slogan and talking about latency and systems that are consistent except for a few carefully controlled writes. That's much closer to how real platforms work than a triangle on a whiteboard.

## A worked example

Take one value stored on two servers, and the link between them breaks.

- **AP:** both sides keep accepting writes and merge later, for example "last write wins" or a CRDT, a data type designed to merge cleanly.
- **CP:** one side refuses writes, say because it can't reach the Raft leader.

You'd pick CP for a bank balance and AP for a "typing..." indicator. The theorem is about exact consistency versus availability during a split, not about "we picked MongoDB so we can't be consistent".

To see what your system really does, run a chaos test: cut the network between two nodes, see which API calls still return 200, and check whether a write on one side shows up when you read on the other.

## Common mistakes

- Using CAP as an excuse to skip transactions on a single Postgres server, where there's no partition to worry about.
- Calling a system "CA". If it can't handle a partition, it's really a single machine.
- Saying "eventually consistent" without any rule for merging conflicts.
- Blaming CAP for problems that are really just slow disks.
- Claiming "we're CP" while clients retry on timeout and charge someone twice.

## A real way this goes wrong

A design doc says "we picked AP", but the app runs on one primary SQL database. During a network split, operators promote a second primary because they believe AP means two writers are fine. Now there are two diverging copies of the data. The fix is to stop using CAP as a label and write down the real behaviour: how much data you can lose on failover, and what happens if two writers ever exist.

## When CAP isn't the right lens

CAP won't tell you whether to use Kafka, how much capacity to buy, or whether Postgres or Cassandra suits you. A single-region database with a replica in the same zone is mostly a latency question, which PACELC covers better. And it's no substitute for actually testing disasters. Design the rule for handling conflicts first, then name it.
