---
title: "Bloom Filters in Storage Engines: Cheap Negative Lookups"
slug: "bloom-filters-in-storage-systems"
description: "How Bloom filters avoid disk reads in LSM trees and caches, how false positives behave, and when a cuckoo or ribbon filter is the better structure."
publishedAt: "2026-07-14"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Databases
  - Storage
  - Algorithms
sources:
  - title: "Space/Time Trade-offs in Hash Coding with Allowable Errors"
    author: "Burton H. Bloom"
    publisher: "Communications of the ACM, 1970"
    url: "https://dl.acm.org/doi/10.1145/362686.362692"
  - title: "Cuckoo Filter: Practically Better Than Bloom"
    author: "Bin Fan, David G. Andersen, Michael Kaminsky, Michael D. Mitzenmacher"
    publisher: "CoNEXT 2014"
    url: "https://www.cs.cmu.edu/~dga/papers/cuckoo-conext2014.pdf"
---

A **Bloom filter** is a tiny structure that answers one question very fast: "Is this key **definitely not** here?" If it says no, you can skip a disk read entirely. If it says yes, the key *might* be there, so you still have to look. It can give false alarms (saying yes when the answer is no) but never misses (saying no when the key is there).

Think of a guest list at a wedding gate, written in a way that lets the guard instantly turn away anyone who certainly isn't invited, while a few uninvited people still get waved through to the second check.

That's why databases built on LSM trees, like RocksDB, LevelDB and Cassandra, keep a Bloom filter for each data file on disk. Most lookups are for keys that aren't in a given file. Spending a few bits of memory per key to avoid reading disk on those misses is one of the best deals in storage.

## How it works

Start with `m` bits, all set to 0. For each key you add, run it through `k` different hash functions and set those `k` bit positions to 1. To check a key, hash it the same way. If any of those bits is 0, the key was never added. If all of them are 1, the key *might* have been added; another key could have set the same bits.

```python
class Bloom:
    def __init__(self, m, k):
        self.bits = bytearray((m + 7) // 8)
        self.m = m
        self.k = k

    def add(self, key: bytes):
        for i in range(self.k):
            h = hash((key, i)) % self.m
            self.bits[h // 8] |= 1 << (h % 8)

    def maybe_contains(self, key: bytes) -> bool:
        for i in range(self.k):
            h = hash((key, i)) % self.m
            if not (self.bits[h // 8] & (1 << (h % 8))):
                return False
        return True
```

With `n` keys added, the false-alarm rate is roughly `(1 - e^{-kn/m})^k`. A handy rule: about 10 bits per key gives around a 1% false-alarm rate, with `k` around `0.7 * m/n`.

Make the filter too small and it says "maybe" to almost everything. Then it's worse than no filter: you pay for the memory **and** still read the disk.

## Why you can't delete from it

A normal Bloom filter can't remove a key. Clearing its bits might clear bits that other keys also rely on. A **counting Bloom filter** stores small counters instead of single bits so it can delete, but it uses more memory.

Real LSM databases sidestep the problem. They build a fresh filter whenever a data file is written or merged, and throw it away with the file. Since those files never change once written, the filter never needs to either.

## When to use something else

**Cuckoo filters** (Fan and others, 2014) store small fingerprints and do support deletion. **Ribbon** and **xor filters** pack more keys into the same memory when the set never changes. If your set is fixed and huge, look at those before building your own. And if you need exact answers for a set that changes all the time, you want an ordinary hash table.

In a design review, the useful question isn't "did we use a Bloom filter?" It's "what does a false alarm cost on this path, and did we size the filter based on that?" A false alarm on a cache lookup costs an extra millisecond. A false alarm that skips a security check is a problem a Bloom filter should never be anywhere near.

## A worked example

In an LSM database, each read checks the Bloom filter for a data file before touching the disk. You choose `m` and `k` for a 1% false-alarm rate based on how many keys you expect. To test it, add a million keys, look up a million keys that aren't there, and check the false alarms come out close to the formula. RocksDB and LevelDB let you set this per table. You never use the filter to *prove* a key exists, only to skip reads for keys that definitely don't.

Another use is a "not on this shard" filter that saves a cross-region lookup.

## Common mistakes

- A filter that's too small, so you get lots of extra disk reads.
- A filter that's far too big, wasting memory.
- Not rebuilding the filter after data files are merged, or after a restore.
- Poor hash functions that clump keys together.
- Using it for security. It roughly leaks what's in the set.
- Changing the filter from several threads without care.
- Getting deletes wrong in a counting filter.
- Treating "maybe" as "yes" and skipping the real lookup, which can make data seem lost.

## When it's the wrong tool

Small datasets that already fit in memory don't need one. If you need exact answers, use a hash table or a set. Permission lists and anything security-sensitive must never be a Bloom filter. If a false alarm is expensive, like starting a huge job, pay for an exact index. For counting how many distinct items you've seen, use HyperLogLog instead. And a 10-row config table doesn't need one at all.
