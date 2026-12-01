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

Paxos is famous for being correct and infamous for being hard to teach. Diego Ongaro and John Ousterhout designed Raft so a working engineer could implement leader election, log replication, and safety without a theory seminar. If you run Kubernetes, you already depend on it: etcd's cluster is a Raft group. Consul, CockroachDB's range leases, and a long list of "we replicated this metadata" services sit on the same algorithm.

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

The guarantee is narrow and easy to misuse. Raft agrees on a **sequence of log entries**. It does not make your application linearizable by itself, does not replicate large blobs cheaply, and does not survive a majority of nodes disappearing. Treat it as a replicated state machine for small, critical metadata (membership, configuration, the head of a stream) not as a general database.

## Terms, logs, and why a leader exists

Time is divided into **terms**, monotonically increasing integers. At most one leader is elected per term. Clients send writes to the leader; the leader appends them to its log and ships `AppendEntries` RPCs to followers. An entry is **committed** once a majority of servers have stored it. Only then may the leader apply it to the state machine and acknowledge the client.

```text
Leader log:   [1:set x=1] [1:set y=2] [2:set x=3]
Follower A:   [1:set x=1] [1:set y=2]
Follower B:   [1:set x=1] [1:set y=2] [2:set x=3]
                      ^ committed up to index 2 if majority has it
```

The safety rule that matters in production: a newly elected leader must have all committed entries from previous terms. Raft enforces this in the election: a candidate only wins if its log is at least as up-to-date as a majority of voters (compared by last-entry term, then index). That rule is why you cannot "just add a blank node and let it become leader" without catching up first.

## Leader election is a timeout, not magic

Followers expect heartbeats. If a follower's election timeout fires, it becomes a candidate, increments its term, votes for itself, and requests votes. Randomized timeouts are not a cute animation in the Raft visualization. They are how the algorithm avoids split votes when several nodes time out together. If you set every node's timeout to the same 150ms in a slow network, you will get flapping elections and a cluster that spends more time campaigning than serving.

Operational translation: election timeout must be several times the typical RPC RTT, and heartbeat interval must be several times smaller than the timeout. Cloud networks with occasional 200ms hiccups need slower timeouts than a rack-local etcd. Tuning this poorly looks like "random leadership changes" in dashboards.

## Membership changes are the sharp edge

The original paper's joint-consensus membership change exists because adding or removing a node changes what "majority" means, and doing it naively can elect two leaders. Most production Raft libraries expose add-voter / remove-voter APIs that implement this carefully. The failure mode you will actually hit is more mundane: a node is replaced with a new disk, rejoins with an empty log, and if you force it into the quorum before it snapshots, you shrink effective durability.

Snapshots exist so followers do not replay a multi-gigabyte log. If snapshotting is slow or disabled, catch-up never finishes and the cluster cannot replace members. That is an ops problem with a paper-shaped cause.

## What Raft will not save you from

- **Disk not fsynced.** If the implementation acknowledges before the log hits stable storage, a power loss can violate the safety the paper assumes. etcd's wal fsync settings are a production decision, not a default to ignore.
- **Clock-dependent leases without fencing.** Many databases layer a leader lease on Raft for read locality. A long GC pause can make two processes believe they hold the lease unless you fence with the Raft term or a similar epoch.
- **Using Raft for bulk data.** Shipping application records through the Raft log turns consensus into your write bottleneck. The usual pattern is: Raft decides the metadata (who owns the shard, where the files live); the bytes go elsewhere.

If you need a mental test for a design review: "If I kill the leader and a follower with a slightly shorter log, can a stale value become committed?" If the answer is not an immediate no with a pointer to the up-to-date election rule, the implementation is not Raft, it is a gossip of logs.

Read the paper's figures for leader election and log matching once. They are clearer than most blog diagrams, and they are the contract your on-call runbook is actually enforcing.

## A worked failure mode

A three-node Raft is deployed across two AZs with two nodes in one AZ; that AZ outage loses quorum. Disk is slow; leader election flaps. Clients talk to followers without linearizable reads and see stale locks. The failure is topology and read semantics. Quorum across failure domains, fast disks, and named read guarantees.

## When this is the wrong tool

Raft is the wrong tool for a cache you can lose. It is heavy for a single-primary Postgres you already have. Do not implement Raft yourself for an app lock. Use a managed consensus store when you truly need it.

Copy-paste from an internal success is still a failure mode. The last team had different traffic, a different datastore, and six months of scars. "Raft Consensus, Explained for Engineers Who Have to Operate It" should be adopted with the scars attached: the dashboard they wished they had, the migration they feared, the incident that made the rule. If those artifacts are missing, you are adopting a slide. Spend a day interviewing the last on-call before you spend a quarter implementing their diagram.
