---
title: "The Event Loop, Microtasks, and Macrotasks, Explained Properly"
slug: "javascript-event-loop-microtasks-macrotasks"
description: "A precise walkthrough of how the JS event loop orders microtasks and macrotasks, with the interleaving bugs that actually bite in production code."
publishedAt: "2025-06-01"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Event Loop
  - JavaScript
  - Async/Await
  - Node.js
  - Performance
---

Most explanations of the event loop stop at "microtasks run before macrotasks." That's true, but it isn't enough to predict what your code will actually do. The useful part is knowing what counts as a microtask, what counts as a macrotask, and how the two queues take turns. Get that wrong and you'll call real bugs "flaky async" when they're completely predictable.

## The queues that matter

JavaScript runs on a single thread, so there's one call stack: the list of functions currently running. When the stack is empty, the runtime takes the next job from one of two separate queues:

- **Microtask queue**: promise `.then`, `.catch` and `.finally` callbacks, `queueMicrotask()`, and the code after an `await`. (An `await` is really just a `.then` in disguise.)
- **Macrotask queue**: `setTimeout`, `setInterval`, `setImmediate` (Node only), I/O callbacks, and UI events in the browser.

The rule that matters: after *every* macrotask finishes, the runtime empties the *whole* microtask queue before it picks up the next macrotask. That includes any new microtasks added while it's emptying it. Microtasks don't get one turn each. They keep running until there are none left.

```javascript
console.log('start');

setTimeout(() => console.log('timeout'), 0);

Promise.resolve()
  .then(() => console.log('microtask 1'))
  .then(() => console.log('microtask 2'));

console.log('end');

// start, end, microtask 1, microtask 2, timeout
```

Both chained `.then` calls run before the `setTimeout`, even though the timeout was set to 0 ms. The microtask queue doesn't give way to the macrotask queue until it's empty.

## Where this bites you

The problem I see most is accidental **starvation**. A microtask that keeps scheduling another microtask never lets the macrotask queue run. So rendering, timers and I/O callbacks all stall.

```javascript
function loop() {
  Promise.resolve().then(loop);
}
loop();
// This starves setTimeout, requestAnimationFrame, and incoming
// network events indefinitely. The tab or process appears frozen
// even though the JS "thinks" it's doing nothing wrong.
```

I've seen this disguised as a retry-with-backoff that used `await Promise.resolve()` instead of `await new Promise(r => setTimeout(r, delay))`. Someone wanted to "yield" and picked the wrong tool. A microtask doesn't give the browser a chance to paint, or the event loop a chance to run timers. Only a macrotask does.

## async/await hides the order, it doesn't change it

`await` schedules the rest of the function as a microtask. So the code after an `await` runs at the same priority as a `.then` callback. Mixing async functions with plain promise chains can produce an order that looks wrong until you trace it queue by queue:

```javascript
async function a() {
  console.log('a start');
  await null;
  console.log('a end');
}

async function b() {
  console.log('b start');
  await null;
  console.log('b end');
}

a();
b();
// a start, b start, a end, b end
```

Both functions run straight through until their first `await`. Then each queues the rest of its body as a microtask, in the order they reached their `await`.

## Node versus the browser

Node's event loop has more phases than the browser's: timers, pending callbacks, poll, check and close callbacks.

- **`process.nextTick()`** runs even before the microtask queue at each phase change. It has higher priority than promises. If you're debugging order in Node and only thinking about promises versus `setTimeout`, you're missing a queue.
- **`setImmediate`** isn't the same as `setTimeout(fn, 0)`. Inside an I/O callback, `setImmediate` always runs before any timer. That's the opposite of what the name suggests.

When chasing an ordering bug, the fastest way to get the right picture is to log at every boundary (the call stack, the microtask drain, each macrotask) instead of guessing from the API names.

## A real way this goes wrong

- A long `Promise.then` chain never gives way to macrotasks, so rendering stops and a progress bar freezes.
- Someone uses `setTimeout(0)` as a fairness hack, and things still run in the wrong batches.
- An unhandled rejection from a microtask crashes the test runner later, somewhere unrelated.

The root mistake is assuming "async" means "gives way to other work". It doesn't. For long work, insert real yields (`scheduler.yield` or splitting the work into chunks), and remember that promises run before the browser paints.

## When this knowledge won't help

- Event loop details won't fix a 200 ms JSON parse. Move that work off the main thread.
- Don't sprinkle `await` inside a loop "to be nice" without measuring.

Learn the event loop to debug ordering problems, not to write puzzles.
