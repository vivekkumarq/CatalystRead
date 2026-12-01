---
title: "Raft Consensus, Explained for Engineers Who Have to Operate It"
slug: "raft-consensus-explained-for-engineers"
description: "What the Raft paper actually guarantees, how leader election and log replication work, and the operational failure modes etcd and Consul still hit."
publishedAt: "2026-07-08"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Consensus
  - Reliability
sources:
  - title: "In Search of an Understandable Consensus Algorithm"
    author: "Diego Ongaro and John Ousterhout"
    publisher: "USENIX ATC 2014"
    url: "https://raft.github.io/raft.pdf"
  - title: "The Raft Consensus Algorithm"
    publisher: "raft.github.io"
    url: "https://raft.github.io/"
---

When several servers keep copies of the same data, they need a way to agree on what that data is, even when some of them crash. That's called **consensus**. The classic algorithm, Paxos, is correct but famously hard to understand. Diego Ongaro and John Ousterhout designed **Raft** so that an ordinary engineer could build and run it.

You probably already depend on it. If you use Kubernetes, its etcd cluster is a Raft group. Consul, CockroachDB and many other systems use Raft to keep their important metadata in sync.

```flow
{
 "title": "Raft: electing a leader and committing a write",
 "nodes": {
  "c": "💻 Client@0,50",
  "l": "👑 Node 1@45,50",
  "f1": "🗄️ Node 2@95,12",
  "f2": "🗄️ Node 3@95,88"
 },
 "steps": [
  {
   "t": "Election",
   "s": "Node 1 hasn't heard from a leader, so it asks for votes. It gets a majority (2 of 3) and becomes leader.",
   "add": "l f1 f2",
   "go": [
    [
     "l>f1: vote for me?",
     "l>f2: vote for me?"
    ],
    [
     "f1>l: yes",
     "f2>l: yes"
    ]
   ],
   "note": {
    "l": "+leader, term 5"
   }
  },
  {
   "t": "A write arrives",
   "s": "The client sends `x = 7` to the leader. It appends it to its log but doesn't apply it yet.",
   "go": [
    [
     "c>l: set x=7"
    ]
   ]
  },
  {
   "t": "Replicate",
   "s": "The leader sends the entry to followers. Once a majority has it stored, it's **committed**.",
   "go": [
    [
     "l>f1: append x=7",
     "l>f2: append x=7"
    ],
    [
     "f1>l: ok"
    ]
   ],
   "note": {
    "l": "+committed"
   }
  },
  {
   "t": "Reply",
   "s": "The leader applies it and answers the client.",
   "go": [
    [
     "l>c: ok"
    ]
   ]
  },
  {
   "t": "Leader dies",
   "tag": "problem",
   "s": "Node 1 crashes. Followers stop getting heartbeats, one times out and starts a new election. Committed data survives because a majority had it.",
   "down": "l",
   "go": [
    [
     "f1>f2: vote for me? term 6"
    ],
    [
     "f2>f1: yes"
    ]
   ],
   "note": {
    "f1": "+new leader"
   },
   "k": "Majority agreement means any two majorities overlap, so committed writes are never lost."
  }
 ]
}
```

Be clear about what Raft gives you. It makes a group of servers agree on an **ordered list of log entries**, nothing more. It doesn't automatically make your whole application consistent, it isn't a cheap way to copy large files, and it stops working if most of the servers are gone. Think of it as a tool for small, critical data, like who's in the cluster, configuration, or who owns which shard, not as a general-purpose database.

## Terms, the log, and why there's a leader

Time is split into **terms**, numbered 1, 2, 3 and so on. Each term has at most one leader.

All writes go to the leader. It adds each write to its log and sends it to the other servers (the **followers**). Once a majority of servers have saved an entry, it's **committed**. Only then does the leader apply it and tell the client "done".

```text
Leader log:   [1:set x=1] [1:set y=2] [2:set x=3]
Follower A:   [1:set x=1] [1:set y=2]
Follower B:   [1:set x=1] [1:set y=2] [2:set x=3]
                      ^ committed up to index 2 if majority has it
```

One safety rule matters more than the rest: a new leader must already have every committed entry. Raft enforces this during voting. A server only gets your vote if its log is at least as up to date as yours. So you can't add an empty new server and let it become leader before it has caught up.

## Elections are just timeouts

Followers expect regular "I'm alive" messages (heartbeats) from the leader. If a follower hears nothing for a while, it assumes the leader is gone. It starts a new term, votes for itself and asks the others for votes.

Each server waits a slightly **random** amount of time before doing this. That randomness isn't decoration; it stops several servers from starting elections at the same moment and splitting the vote. Give every server the same 150 ms timeout on a slow network and the cluster spends more time holding elections than doing work.

In practice: the election timeout should be several times longer than a normal network round trip, and heartbeats several times more frequent than the timeout. A cloud network with occasional 200 ms delays needs longer timeouts than servers in the same rack. Get this wrong and your dashboards show "random leader changes".

## Adding and removing servers is the risky part

Adding or removing a server changes what "a majority" means. Doing it carelessly could let two leaders exist at once, so the paper describes a careful two-step method, and good Raft libraries give you safe add and remove operations.

The problem you're more likely to hit is simpler. A server gets a new, empty disk and rejoins. If you count it toward the majority before it has caught up, you've quietly made your data less safe.

To catch up quickly, a new server receives a **snapshot** instead of replaying a huge log from the beginning. If snapshots are slow or turned off, it never catches up, and you can't replace servers at all.

## What Raft won't protect you from

- **Unsaved disk writes.** If your setup says "saved" before data really reaches the disk (an fsync), a power cut can break the guarantees. In etcd, the disk-sync settings are a real decision, not a default to ignore.
- **Leases with no fencing.** Some databases give the leader a time-based "lease" so it can serve reads quickly. A long garbage-collection pause can make two servers both think they hold it. Guard against this with the term number or a similar counter.
- **Pushing bulk data through Raft.** Sending every application record through the log makes consensus your write bottleneck. Usually Raft decides the metadata, such as who owns a shard and where files live, and the actual data goes elsewhere.

A good question for any design review: "If I kill the leader and a follower that's slightly behind, could an old value end up committed?" The answer should be an immediate no, because of the voting rule above. If it isn't, it's not really Raft.

The paper's diagrams for elections and log matching are clearer than most blog posts. They're worth reading once.

## A real way this goes wrong

Someone runs three Raft servers across two availability zones, with two in the same zone. That zone goes down, the majority is gone, and the cluster stops. Slow disks cause constant leader elections. Clients read from followers without asking for up-to-date reads and see old values.

The fixes: spread servers so no single failure takes out a majority, use fast disks, and be explicit about which kind of read each client gets.

## When not to use it

Don't use Raft for a cache you can afford to lose. It's overkill if you already have a single-primary Postgres that does the job. And don't write your own Raft just to get a lock for your app; if you really need consensus, use a managed store that already does it.
