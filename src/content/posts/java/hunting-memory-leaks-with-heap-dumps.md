---
title: "Hunting Memory Leaks with Heap Dumps"
slug: "hunting-memory-leaks-with-heap-dumps"
description: "A Java memory leak is always a reachability bug. Heap dumps let you find exactly which reference is holding on, instead of guessing at flags."
publishedAt: "2025-07-17"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - Memory Leaks
  - Heap Dumps
  - Debugging
---

A Java "memory leak" means something specific: an object that's no longer needed, but is still **reachable** from a GC root, so the garbage collector, quite correctly, refuses to free it.

There's no equivalent of C's dangling pointer or forgotten `free`. Every leak traces back to some live chain of references. That's good news: it means every leak can be found with the right tool, not by luck.

## Capturing a heap dump

You can take a dump of a running process, without restarting it, using `jcmd` or `jmap`:

```
jcmd <pid> GC.heap_dump /tmp/app-heap.hprof
```

To diagnose an actual `OutOfMemoryError` crash, configure the JVM to dump automatically at the moment it fails. It's worth having this on in production by default. The dump captures the exact state that caused the crash, which you can never perfectly reproduce afterwards:

```
-XX:+HeapDumpOnOutOfMemoryError
-XX:HeapDumpPath=/var/dumps/
```

For a slow leak, as opposed to a single crash, the useful technique is to take **two** dumps under similar load, far enough apart that the leak has visibly grown, and compare them. A class whose instance count grows steadily between the two, while everything else stays flat, is your prime suspect.

## Reading a dump: dominators, not just counts

When you open a dump in Eclipse Memory Analyzer (MAT) or JDK Mission Control, the instinct is to sort by instance count and look at the biggest number. That's a fair start.

The more precise tool is the **dominator tree**. For each object, it shows how much **total** memory would be freed if that object became unreachable, counting everything it keeps alive underneath it (its **retained size**).

```
Leak Suspects Report (MAT):
  1 instance of "com.example.cache.SessionCache" occupies 340 MB (72% of heap)
    - retains 890,000 instances of "com.example.model.UserSession"
```

One `SessionCache` keeping 340 MB alive tells a clear story by itself: something keeps adding entries to this cache and never removes them.

MAT's **Leak Suspects** report automates exactly this. It looks for objects whose retained size is out of proportion to the rest of the heap and reports them directly. That's usually the fastest route to a diagnosis.

## The path to a GC root is the real answer

Once you've found the object holding too much memory, the real question is **why is it still reachable?** The answer is the path from that object back to a GC root:

```java
public class SessionCache {
    // Grows forever: nothing ever removes an entry, and this is a static field —
    // reachable for the entire lifetime of the classloader that defines it
    private static final Map<String, UserSession> CACHE = new HashMap<>();

    public void put(String id, UserSession session) {
        CACHE.put(id, session);
    }
}
```

MAT's "Merge Shortest Paths to GC Roots" shows exactly this: `SessionCache.CACHE`, a static field, leading to a GC root, with the `HashMap`'s bucket array and every entry in between.

Once you see the field, the fix is usually obvious. Either bound the cache with an eviction policy (Caffeine, an LRU wrapper, a TTL), or explicitly remove entries when they're no longer needed.

## Common leak patterns

| Pattern | Symptom in dump |
| --- | --- |
| Unbounded static cache/map | One class dominates retained size, growing over time |
| Listener registered but never removed | Many instances of a listener interface, retained by the publisher |
| `ThreadLocal` never cleared | Retained by thread objects, especially visible in pooled-thread apps |
| Inner class holding an outer reference longer than needed | Outer class instances retained via synthetic `this$0` field |

Heap dump analysis has a reputation for being intimidating, but the workflow is short:

1. Find the dominator with the outsized retained size.
2. Trace its path to a GC root.
3. You're now looking at the exact line of code responsible.

The hard part is remembering to take the dump **before** restarting the leaking process. A restart resets the leak, and the evidence, back to zero.

## A real way this goes wrong

A team dumps a 32 GB JVM's heap onto the same disk as the database. The disk fills up, causing a second outage. Then they analyse the dump by staring at `byte[]` counts, without a dominator tree. They delete a cache that was working fine, and miss a listener list that grew with every request.

The mistake is careless dump handling and analysis without dominators. Use `jcmd` with care, move dumps off the box, and follow the GC-root path for the class that's growing.

## When it's the wrong tool

A heap dump is the wrong first tool for a CPU problem. It's dangerous on a disk that's nearly full. Allocation flame graphs can find heavy allocation churn without a dump. Take a dump when retained memory keeps growing, and you have somewhere safe to store the file.
