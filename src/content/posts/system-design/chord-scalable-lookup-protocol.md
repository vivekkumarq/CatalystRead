---
title: "Chord: Scalable Lookup in a Circular Key Space"
slug: "chord-scalable-lookup-protocol"
description: "Stoica, Morris, Karger, Kaashoek, and Balakrishnan, SIGCOMM 2001: successor pointers, finger tables, and the DHT ring everyone still draws."
publishedAt: "2026-08-01"
category: "System Design"
tags:
  - System Design
  - DHT
  - Peer-to-Peer
  - Consistent Hashing
sources:
  - title: "Chord: A Scalable Peer-to-peer Lookup Service for Internet Applications"
    author: "Ion Stoica, Robert Morris, David Karger, M. Frans Kaashoek, Hari Balakrishnan"
    publisher: "SIGCOMM 2001"
    url: "https://pdos.csail.mit.edu/papers/chord:sigcomm01/chord_sigcomm.pdf"
  - title: "Consistent Hashing and Random Trees"
    author: "David Karger et al."
    publisher: "STOC 1997"
    url: "https://www.cs.princeton.edu/courses/archive/fall09/cos518/papers/karger-consistent-hash.pdf"
---

The Chord paper (Stoica and others, SIGCOMM 2001) gave us the picture on every **DHT** (distributed hash table) slide. Keys and nodes sit on a circle, each key is stored on the next node clockwise (its **successor**), and lookups jump closer in big leaps. Chord took consistent hashing (Karger and others) and turned it into a way of finding keys. Each node keeps only about `log n` pointers, and a lookup takes about `log n` hops, as long as the hashing spreads things evenly.

## The successor makes it correct; fingers make it fast

Every node knows its successor, and usually a short list of the next few in case one dies. That alone is enough to find any key: just walk around the circle. But at internet scale, walking one node at a time is far too slow.

So each node also keeps a **finger table**: pointers to the nodes found at distances 1, 2, 4, 8, 16 and so on around the circle. To find key `k`, a node jumps to its farthest finger that doesn't go past `k`, and that node does the same. Each hop at least halves the remaining distance, like binary search on a circle.

```text
node 8 fingers: 8+1 → 14, 8+2 → 14, 8+4 → 21, 8+8 → 32, ...
lookup key 30: jump toward 32, then walk back via successors
```

When nodes join or leave, the ring repairs itself through **stabilisation**: nodes tell their successors about themselves and refresh their fingers. This is easy to get slightly wrong. A careless join can leave a gap in the ring, after which lookups loop forever or lose keys. Real DHTs spend as much code on nodes coming and going as on the lookup itself.

## What Chord assumed, and what operators run into

Node ids come from hashing (SHA-1) the IP address, or from random bits. If ids bunch together, some nodes get too much load and lookups take more hops. **Virtual nodes**, where one machine appears at several points on the circle, spread things out; Dynamo later used the same trick.

Chord stores each key on one successor; keeping copies means also storing it on the next few. And Chord only finds a node. It doesn't decide what happens when two writers update the same key; that's for whatever you build on top.

Compared with Kademlia, Chord's hop-by-hop chase suffers more from slow network round trips. Compared with a central index, Chord has no single point of failure, but also no easy answer to a malicious node lying about its successor. The paper is about scalable lookup, not a full security design.

## Why it's still worth knowing

Every "shard by `hash(key) % N`" conversation is really Chord without the routing. When N changes, modulo hashing moves most keys, while a ring moves only a small share. Cassandra's tokens, Dynamo's partitions and Kubernetes ring hashers are all relatives.

When someone proposes peer-to-peer service discovery with no central control plane, they're proposing a DHT, and Chord is the simplest statement of the rule that keeps it correct: **the successor of key k is the live node with the smallest id that's ≥ k, wrapping around at the end of the circle**.

If you build a ring, test nodes joining and leaving while lookups are running. Test a successor crashing, so the backup list is used. Test the wrap-around at id 0. The paper's proofs assume the ring eventually settles; your tests shouldn't assume that.

Use Chord's approach when you need decentralised lookup with little state per node. If you have 12 servers and need strictly consistent metadata, use a coordination service instead. Drawing a circle on a whiteboard isn't a design; naming successor, finger table and stabilisation is.
