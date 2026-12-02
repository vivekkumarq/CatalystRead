---
title: "Browser Memory Profiling and Leak Hunting"
slug: "browser-memory-profiling-and-leak-hunting"
description: "A practical workflow for finding and fixing JavaScript memory leaks in browser apps using heap snapshots, detached DOM detection, and retainer analysis."
publishedAt: "2026-02-18"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Frontend Engineering
  - Debugging
  - JavaScript
---

Memory leaks in browser apps rarely announce themselves. Nobody files a ticket saying "the heap grew 40 MB in an hour". Users just say the tab got sluggish, or crashed after being open all day. By the time anyone notices, the leak has usually been there for months, quietly holding on to detached DOM nodes or closures nobody remembers writing.

## Take heap snapshots and compare them

The core workflow in Chrome DevTools' Memory panel is **comparison**:

1. Take a heap snapshot.
2. Repeat one action several times, such as opening and closing a modal, moving between two routes, or mounting and unmounting a component.
3. Take another snapshot.
4. Compare the two.

A healthy app returns close to where it started once the action finishes and garbage collection runs. A leaking one keeps piling up objects with every repetition.

The "Comparison" view shows objects created between the two snapshots that were never freed. Sort by **retained size**, not shallow size. A tiny object holding a reference to a big subtree is often the real leak, even though it looks negligible itself.

## Detached DOM nodes

The most common front-end leak is a **detached DOM node**: an element removed from the page but still kept alive by a JavaScript reference.

It happens all the time with event listeners. You attach a listener, remove the element, but never call `removeEventListener` or unmount the component that owns the reference. The listener's closure keeps the whole tree of nodes alive.

```javascript
class Widget {
  constructor(el) {
    this.el = el;
    this.handler = () => this.onResize();
    window.addEventListener('resize', this.handler);
  }

  destroy() {
    // Without this, `this` (and everything it references,
    // including this.el) is retained by the window listener forever.
    window.removeEventListener('resize', this.handler);
  }
}
```

In the heap snapshot, filter by "Detached" to find DOM nodes that are no longer on the page but are still held in memory. The retainer tree under each one shows exactly what's holding on to it. It's usually an event listener, a closure captured by a timer, or a cache keyed by element that never evicts anything.

## Other common leak sources

- **Caches that grow forever.** A memoisation `Map` that's never cleared, keyed by request parameters that are different every time.
- **Timers.** `setInterval` calls that are never cleared when a component is torn down keep their whole closure alive.
- **Subscriptions.** Observable subscriptions, WebSocket message handlers and third-party SDK callbacks are easy to register and easy to forget to remove. That's especially true in single-page apps, where components mount and unmount constantly without a full page reload to reset everything.

## A repeatable way to hunt

- **Use a tight action loop** rather than general browsing. A leak shows up as a clear staircase in the memory timeline instead of noise.
- **Force garbage collection before each snapshot** (DevTools has a button), so you only compare memory that should really have been freed.
- **Record an allocation timeline** for leaks that build up gradually across many different actions. It shows which call stack allocated memory that outlived its expected life.
- **Fix one leak at a time** and run the comparison again. Leaks stack up, and fixing the biggest one sometimes reveals a smaller one that was hiding behind it.

## A worked example

Take a heap snapshot after using a dashboard, interact with it, then take another and compare. A detached `HTMLDivElement`, with a listener from a charting library, survives after you "close" the chart. Destroying the chart in the `useEffect` cleanup fixes it.

Allocation sampling also finds a large `Array` copied on every scroll. Take three snapshots to confirm the growth keeps climbing rather than being noise.

A Playwright test that opens and closes a modal 50 times and checks the node count through a debug hook is optional, but gold.

## Common mistakes

- Profiling with DevTools open and forgetting it changes GC behaviour.
- Blaming React for a `Map` your own code fills and never clears.
- Assuming a `WeakMap` frees things instantly.
- Closures that capture the entire Redux store.
- Detached nodes still held by a cache keyed by id.
- Taking snapshots right after page load, with no baseline.
- Production heaps too big to open at all.

## When memory tools are the wrong tool

Janky scrolling is a CPU problem; use the Performance panel and a flame graph. Server memory needs JFR or similar, not Chrome. If your tab is meant to stay open all day, don't hunt leaks in a 5-minute session; reproduce the real duration. Memory tools won't fix a 200 MB image. If the leak might be in a browser extension, test in a clean profile. And skip heap snapshots as a first step when the problem is a 400 ms Largest Contentful Paint.
