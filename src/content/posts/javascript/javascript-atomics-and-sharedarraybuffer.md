---
title: "SharedArrayBuffer and Atomics: Shared Memory Without Inventing a Mutex Wrong"
slug: "javascript-atomics-and-sharedarraybuffer"
description: "When worker threads should share a buffer, how Atomics.wait and compareExchange actually work, and the security history that still gates SAB."
publishedAt: "2026-08-11"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - JavaScript
  - Concurrency
  - Web Workers
  - Performance
---

Most frontend code should pass data between threads with messages: `postMessage`, which copies the data, or a transferable `ArrayBuffer`, which hands it over. Message passing is safe because the two sides never touch the same memory at once.

`SharedArrayBuffer` (SAB) is for the few cases where copying every frame is the actual bottleneck: audio processing, WebAssembly memory, video codecs and lock-free ring buffers. It's also how you accidentally create **data races**, where two threads read and write the same memory at the same time and the result depends on luck. JavaScript spent years pretending threads weren't its problem.

## First, isolation and the headers

Browsers only make SAB available on pages that are **cross-origin isolated**. That means sending these headers (or a documented equivalent):

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`

This isn't red tape. It's left over from the Spectre attacks, where shared memory could be used as a very precise timer to read secrets. If `typeof SharedArrayBuffer === "undefined"` in production, check your isolation headers before you rewrite any code.

Workers still don't share JavaScript objects. They share a block of raw bytes, and you decide the layout. For example: 4 bytes for a sequence number, 4 bytes for a lock, then the data. Write that layout down once. The next engineer won't guess it from `Int32Array` indexes.

## Only use Atomics on shared memory

Plain `i32[0]++` from two workers is a race. Both can read the same old value and both write back the same new one, so one update is lost.

The `Atomics` operations are the ones the memory model guarantees:

- `Atomics.add`, `Atomics.compareExchange`, `Atomics.load` and `Atomics.store` read and write safely.
- `Atomics.wait` and `Atomics.notify` let a worker sleep until another thread changes a value. That's much better than a busy loop that spins and heats up a laptop. On the main thread, use `Atomics.waitAsync` instead.

```javascript
// producer
Atomics.store(i32, 0, 1);
Atomics.notify(i32, 0, 1);

// consumer worker
Atomics.wait(i32, 0, 0); // park until not 0
const ready = Atomics.load(i32, 0);
```

Calling `wait` on the main thread is forbidden for good reason: it would freeze the page. Use `waitAsync`, or do the waiting in a worker.

## A lock you can actually review

A spinlock built on `compareExchange` (a loop that keeps trying to grab the lock) is a teaching toy. In a browser, a background tab is slowed down, and the spinlock can get stuck. Better options:

1. A lock based on `wait` and `notify`.
2. Better still, a **single-producer, single-consumer (SPSC) ring buffer**: one thread writes, one thread reads, and atomic head and tail positions mean no lock is needed at all.

If you think you need a general-purpose mutex, first ask whether the work should be a job queue that hands ownership over, instead of shared data that both sides change.

WebAssembly threads (compiled from C or C++ pthreads) are built on this same feature. If your build turns on threads, you also inherit the SAB requirements, and data races in the C++ as well as the JavaScript. Treat that shared memory as dangerous: no JavaScript object graphs in it, and don't assume something like `Date.now` keeps operations in order.

Use shared memory when profiling shows copying is the cost. Use messages when a race would be worse than a copy. Following that split keeps you out of a three-year-old GitHub issue titled "random NaNs in the audio thread."

## Example: an SPSC ring buffer

1. A producer worker writes audio samples into a `Float32Array` view of the SAB.
2. The head and tail positions are `Int32` values, updated only with `Atomics`.
3. The producer moves `tail` forward only *after* the data is written.
4. The consumer waits with `Atomics.wait` on a sequence number, then `load`s `tail`, copies a chunk out, moves `head` forward, and `notify`s the producer if the buffer was full.

There's no mutex. Two producers on the same ring isn't supported. That's what "single" in SPSC means.

Write down the byte offsets in one comment block. For tests, run two workers in Node (`worker_threads`) with a predictable fill pattern, and check there are no torn reads (half-written data). Put a sequence number next to the data, or wrap the data in a checksum for the test.

## Common mistakes

- **Non-atomic `++` on positions.** Updates get lost and the buffer overflows.
- **`wait` on the main thread.** It throws or is forbidden, and risks freezing the page.
- **Missing COOP/COEP headers.** SAB is undefined, so the feature silently doesn't work. Teams then "fix" it with a copying polyfill and lose the whole point.
- **A spin loop instead of `wait`/`notify`**, burning a whole CPU core.
- **Writing after transferring.** Posting the buffer to a worker as a transfer, then still writing to it from the main thread.
- **Byte order with WebAssembly.** Mixing different views without a written decision on endianness (byte order).
- **Background tab throttling.** Spinlocks get stuck. Even with `wait`/`notify`, you need a timeout so a dead producer doesn't leave a worker asleep forever.

The root cause is shared memory without a protocol. Decide who writes which position, use `Atomics`, and set the isolation headers.

## When not to use SharedArrayBuffer

- For UI state, Redux stores or DOM nodes, use message passing.
- To send JSON to a worker, `postMessage` is enough.
- If a race would be a security or money bug, and nobody has reviewed the memory model, don't.
- If copying 128-byte messages doesn't show up in the profile, you don't need shared memory.
- If third-party iframes stop you from setting the isolation headers, SAB isn't available in the browser. Use workers with transferables.
- Don't invent a mutex when a queue message would do.

Use SAB for high-rate numeric pipelines that you can prove are correct.

## Checklist

- Isolation headers are confirmed in production, not just on localhost.
- Shared positions are only touched with `Atomics`, and the layout is written down.
- No `wait` on the main thread. Prefer SPSC to a homemade mutex.
- Copying was profiled before choosing SAB. When a worker exits, any waiting threads are woken up.
