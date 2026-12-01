---
title: "Consistent Hashing, Explained From First Principles"
slug: "consistent-hashing-explained"
description: "How consistent hashing limits data movement when nodes join or leave, and why virtual nodes are what makes it actually balanced."
publishedAt: "2025-06-19"
updatedAt: "2026-09-12"
category: "System Design"
tags:
  - System Design
  - Distributed Systems
  - Scalability
  - Databases
sources:
  - title: "Consistent Hashing and Random Trees: Distributed Caching Protocols for Relieving Hot Spots on the World Wide Web"
    author: "David Karger, Eric Lehman, Tom Leighton, Matthew Levine, Daniel Lewin, Rina Panigrahy"
    publisher: "STOC 1997"
    url: "https://dl.acm.org/doi/10.1145/258533.258660"
  - title: "Dynamo: Amazon's Highly Available Key-value Store"
    author: "Giuseppe DeCandia et al."
    publisher: "SOSP 2007"
    url: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf"
---

The simple way to spread keys across servers is `server = hash(key) % N`. It works until N changes. Add or remove one server and the answer changes for almost every key. For a cache, that means nearly everything misses at once; for a database, nearly all the data has to move. Consistent hashing is the trick that keeps that number small.

```flow
{
 "title": "Adding a cache server without moving everything",
 "metrics": [
  "Keys moved"
 ],
 "nodes": {
  "k": "🔑 user:42@0,50",
  "ring": "🌐 Hash ring@40,50",
  "a": "🖥️ Server A@90,8",
  "b": "🖥️ Server B@90,50",
  "c": "🖥️ Server C@90,92"
 },
 "steps": [
  {
   "t": "The modulo way",
   "tag": "problem",
   "s": "`hash(key) % 3` picks a server. Add a fourth server and the formula changes for almost every key, so nearly the whole cache goes cold at once.",
   "add": "k a b c",
   "m": {
    "Keys moved": "!~75%"
   }
  },
  {
   "t": "Put servers on a ring",
   "tag": "idea",
   "s": "Hash each server onto a circle of numbers. Hash each key onto the same circle. A key belongs to the next server clockwise.",
   "add": "ring ring-a ring-b ring-c",
   "go": [
    [
     "k>ring: hash = 0.61"
    ],
    [
     "ring>b: next clockwise"
    ]
   ]
  },
  {
   "t": "Add a server",
   "s": "A new server lands at one spot on the ring. Only the keys between it and its neighbour move to it. Everything else stays put.",
   "note": {
    "b": "gives up a slice"
   },
   "m": {
    "Keys moved": "+~25%"
   }
  },
  {
   "t": "Smooth it with virtual nodes",
   "tag": "result",
   "s": "Each server is placed at many points on the ring, so load spreads evenly and a removed server's keys scatter across all the others.",
   "k": "Consistent hashing moves about 1/N of the keys when N changes, not almost all of them."
  }
 ]
}
```

## Put servers and keys on the same circle

Imagine a circle of numbers, usually 0 up to about 4 billion (2^32 - 1), wrapping back to 0. Hash each server to a spot on the circle. Hash each key to a spot too. A key belongs to the first server you meet going clockwise from it.

```text
Ring (0 ---------------------------- 2^32-1, wraps around)

     NodeA(120)      NodeB(4500)         NodeC(9800)
        |               |                    |
   key(80) -> A    key(2000) -> B      key(6000) -> C
```

Now remove `NodeB`. Only the keys that belonged to B have to move, and they all go to the next server clockwise, `NodeC`. Every other key stays exactly where it was. Adding a server works the same way in reverse: it only takes keys from its clockwise neighbour.

## Virtual nodes even out the load

With only a few servers, their spots on the circle land wherever the hash puts them. One server might end up owning a huge stretch of the circle and get far more traffic than the others.

The fix is **virtual nodes**: put each real server on the circle many times, typically 100 to a few hundred, using names like `serverA:0`, `serverA:1` and so on.

```python
class ConsistentHashRing:
    def __init__(self, virtual_nodes=150):
        self.virtual_nodes = virtual_nodes
        self.ring = {}  # hash -> physical node
        self.sorted_hashes = []

    def add_node(self, node):
        for i in range(self.virtual_nodes):
            h = hash(f"{node}:{i}")
            self.ring[h] = node
            bisect.insort(self.sorted_hashes, h)

    def get_node(self, key):
        h = hash(key)
        idx = bisect.bisect(self.sorted_hashes, h) % len(self.sorted_hashes)
        return self.ring[self.sorted_hashes[idx]]
```

More virtual nodes give a more even spread, but the map you keep in memory and search gets bigger. It's a setting you tune, not something you decide once.

## Where you'll see it

It's the same idea under different names:

| Use case | What's being placed on the ring |
| -------- | -------------------------------- |
| Memcached / Redis client-side sharding | Cache servers, hashed by connection string |
| DynamoDB, Cassandra partitioning | Storage nodes, hashed by token range |
| Load balancer session affinity | Backend servers, hashed by server identity |

The point in every case is the same. When the number of servers changes, only about 1/N of the keys move, not nearly all of them. It doesn't give perfect balance or zero movement; it gives small, proportional movement instead of a full reshuffle.

If your system can live with a full reshuffle, say a nightly batch job or a service with a maintenance window, a hash ring may not be worth the extra complexity. It earns its place when servers join and leave while the system stays live.

## A bit of history

Karger and colleagues introduced consistent hashing in 1997 for web caches, so the cache hit rate wouldn't collapse when servers came and went. Amazon's Dynamo paper later made virtual nodes (it called them "tokens") the standard, because real clusters are small and a few positions on the circle leave some servers overloaded. Cassandra, Riak and many memcached client libraries copied that design.

There are newer cousins too. **Jump hashing** and **rendezvous hashing** (also called HRW) solve the same "move as little as possible" problem without storing a big map, and rendezvous hashing handles servers of different sizes easily. The circle is still the best way to picture it.

## How it goes wrong

- Too few virtual nodes, so after scaling up one server owns a third of all keys.
- Using the ring for sticky sessions with no replica, so when a server dies its users lose their sessions.
- Reads and writes using different hash functions, so lookups go to the wrong server.

Use plenty of virtual nodes, keep a few replicas of each key, use one hash function everywhere, and test adding and removing servers before you need to.

## When you don't need it

With only two servers, `% 2` is fine. It doesn't replace a database. And hashing user ids scatters them randomly, so if you need range queries ("all orders between these dates"), hashing is the wrong way to split the data. Reach for consistent hashing when you need to grow or shrink a cache or a set of shards while moving as little data as possible.
