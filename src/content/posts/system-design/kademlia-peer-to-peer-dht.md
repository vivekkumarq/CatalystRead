---
title: "Kademlia: XOR Distance and the DHT That Stuck"
slug: "kademlia-peer-to-peer-dht"
description: "Maymounkov and Mazières: k-buckets, XOR metric, and why BitTorrent and Ethereum-style discovery still look like this paper."
publishedAt: "2026-09-19"
category: "System Design"
tags:
  - System Design
  - DHT
  - Peer-to-Peer
  - Networking
sources:
  - title: "Kademlia: A Peer-to-peer Information System Based on the XOR Metric"
    author: "Petar Maymounkov and David Mazières"
    publisher: "IPTPS 2002"
    url: "https://pdos.csail.mit.edu/~petar/papers/maymounkov-kademlia-lncs.pdf"
  - title: "BitTorrent DHT protocol"
    publisher: "BitTorrent Enhancement Proposals"
    url: "https://www.bittorrent.org/beps/bep_0005.html"
---

Chord made distributed hash tables (DHTs) famous with its ring. **Kademlia** (Maymounkov and Mazières, IPTPS 2002) made them practical to run, by choosing a measure of distance that fits how you want to route: **XOR**.

Node ids and keys live in the same 160-bit number space. The distance between two ids is `a XOR b`. In plain terms, the more leading bits two ids share, the closer they are. To find a key, you keep asking the nodes you know that are closest to it, several at once, until nobody can point you any closer.

## The routing table prefers old friends

Each node keeps lists called **k-buckets**, one for each length of shared prefix. Each bucket holds up to `k` contacts, often 20. Buckets for ids close to your own get split finely as you learn more; buckets for distant ids stay coarse.

The key detail is how a full bucket treats newcomers: it prefers to keep **nodes that have been online longest**. In networks where people join and leave constantly, a node that's been up for hours is more likely to stay up. That one bias is a big reason Kademlia coped with BitTorrent's millions of home users.

A lookup sends `FIND_NODE` or `FIND_VALUE` to the `α` closest contacts you know (α is small, often 3, and these requests go in parallel). Their replies give you closer nodes, and you repeat. A value, like a file block or the list of peers sharing a torrent, is stored on the `k` nodes closest to its key. It has to be republished regularly or it expires. A DHT is not your hard disk.

```text
want key K
known: {n1, n2, n3} closest so far
query α of them → learn closer set
repeat until round trips stop improving
store/get on k closest
```

## Why XOR is clever, not cute

XOR distance is the same in both directions, and it lets each node use one routing table to reach **any** key. Lookups take about `log n` hops if ids are spread evenly.

Compared with Chord's one-hop-at-a-time chase, Kademlia's parallel requests hide slow connections, which matters when peers are on home internet. Compared with a central tracker, there's no single point to overload. There's also no single operator to send a takedown notice to, which is as much a social property as a technical one.

Security is the paper's quiet gap. An attacker can create many fake nodes (a **Sybil** attack) and surround a key. An **eclipse** attack fills a victim's routing table with attacker nodes so it can't reach honest ones. Real deployments add challenge tokens, limit who gets into routing tables, and sometimes start from a trusted list of nodes. Ethereum's node discovery (discv4 and discv5) and IPFS both use Kademlia plus about a decade of these defences.

## When a DHT is the wrong choice

If you have a membership service and a few hundred servers in one private network, consistent hashing plus gossip is simpler. If you need reads that are always up to date, a DHT can't give you that. And if attackers can choose ids, evenly spread ids are something you have to enforce, not something you get by default.

Use Kademlia when you need lookups among **many untrusted peers who come and go**, and values can be cached and republished. Even if you never use XOR, borrow the k-bucket rule of preferring members that have proven they stay up; it helps any gossip table.

Finally, measure how well your lookups run in parallel. Asking one hop at a time over a 200 ms network is how DHTs earned a reputation for being slow, even though the protocol tells you to send requests in parallel.
