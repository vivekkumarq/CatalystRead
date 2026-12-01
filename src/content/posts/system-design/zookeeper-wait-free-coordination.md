---
title: "ZooKeeper: Wait-Free Coordination for a Distributed System"
slug: "zookeeper-wait-free-coordination"
description: "Hunt, Konar, Junqueira, and Reed's USENIX ATC 2010 paper: a filesystem-shaped API, linearizable writes, and why watches beat homemade leader locks."
publishedAt: "2026-08-15"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Coordination
  - ZooKeeper
sources:
  - title: "ZooKeeper: Wait-free coordination for Internet-scale systems"
    author: "Patrick Hunt, Mahadev Konar, Flavio P. Junqueira, and Benjamin Reed"
    publisher: "USENIX ATC 2010"
    url: "https://www.usenix.org/legacy/event/atc10/tech/full_papers/Hunt.pdf"
  - title: "ZooKeeper documentation: watches"
    publisher: "Apache ZooKeeper"
    url: "https://zookeeper.apache.org/doc/current/zookeeperProgrammers.html"
---

It's easy to dismiss Apache ZooKeeper as "that thing Hadoop used to pick a leader". The 2010 USENIX ATC paper by Hunt, Konar, Junqueira and Reed describes something more deliberate: a small **coordination service** that application developers can build locks, leader election and similar tools on, so they stop inventing broken distributed locks of their own.

They call it **wait-free**. That's about the client API, not about being magically fast. A client never has to wait for other clients' requests to finish before its own can make progress. A slow lock holder doesn't hold up someone else's unrelated `create` call. That's what let ZooKeeper sit underneath MapReduce, HBase, early Kafka controllers, and many "if my node exists, I'm alive" services.

## The data is shaped like a file system, on purpose

ZooKeeper stores small entries called **znodes**, arranged in a tree like folders. Each znode has a little data, possibly children, and a version number. Two flags make it useful:

- **Ephemeral** znodes are deleted automatically when the client that created them disconnects or dies.
- **Sequential** znodes get a number added to their name by the server, always increasing.

Put those two together and you can build locks and barriers without writing your own consensus protocol in every app.

All writes go through a leader and are applied in one strict order. Reads, though, can be served by any server, and a server that's a little behind can return an old list. Teams that treat every read as perfectly up to date end up with two "leaders" at once. The paper is clear about this: if you must see the latest write, read from the leader or call `sync` first.

## Watches fire once

A **watch** tells you when a znode changes, but only once. After it fires, you have to set it again. Forgetting that is the classic bug: you handle one event, never re-register, and never find out that the lock holder died.

Watches also aren't a guaranteed message queue that survives network splits. Think of them as a hint saying "go and look again", tied to your session.

```text
Client A: create /locks/job-0000000042 ephemeral sequential
Client B: create /locks/job-0000000043 ephemeral sequential
Client B: getChildren /locks + watch
          if 42 is gone, B may enter the critical section
```

This is where "wait-free" pays off. Client B isn't stuck inside ZooKeeper waiting for A. It sets a watch and gets on with other work. When A dies, its session expires, its ephemeral znode disappears, and B is told. The waiting is handled by sessions timing out, not by a lock held inside the server.

## What belongs in ZooKeeper, and what doesn't

The paper's performance numbers assume **small** znodes and coordination-level traffic: a few updates, not a flood. Stuffing megabytes of config into a znode, or using the tree as a general message log, makes ZooKeeper the bottleneck of your whole application. Kafka eventually moved its cluster metadata out of ZooKeeper for similar reasons: a coordination service isn't designed to store large volumes of records.

Running it well:

- The cluster (the **ensemble**) needs a majority to work, so five servers spread across failure domains is the usual setup.
- The speed of the disk holding the transaction log decides your slowest requests.
- Adding "observer" servers helps reads, not writes.
- If your session timeout is shorter than a garbage-collection pause on a client, ZooKeeper thinks the client died. You get false deaths and a storm of lock handovers.

If you were designing a new control plane today, you might pick etcd or a Raft library instead. The paper's ideas still hold: a small, ordered tree of entries you can watch, ephemeral nodes that show who's alive, and a clear split between strictly ordered writes and cheaper reads. Copy those patterns. Don't copy the "let's store everything in znodes" phase that every cluster seems to go through at 2 a.m.
