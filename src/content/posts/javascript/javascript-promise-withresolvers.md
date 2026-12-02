---
title: "Promise.withResolvers: The Deferred You Used to Write Wrong"
slug: "javascript-promise-withresolvers"
description: "Promise.withResolvers() as standard library: one promise, exposed resolve/reject, and the queue/test patterns that no longer need a Deferred class."
publishedAt: "2026-09-11"
category: "JavaScript"
tags:
  - JavaScript
  - Promises
  - Async
  - ECMAScript
sources:
  - title: "Promise.withResolvers()"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/withResolvers"
  - title: "TC39 Promise.withResolvers"
    publisher: "TC39"
    url: "https://github.com/tc39/proposal-promise-with-resolvers"
---

Sometimes you need to create a Promise now and resolve it later, from somewhere else in your code. This is called the **"deferred" pattern**. You keep the `resolve` and `reject` functions outside the function you pass to `new Promise`.

It turned up in every test helper and message queue. People wrote it with a `let resolve` in an outer scope, got the types wrong, or even subclassed Promise.

**`Promise.withResolvers()`** does it for you. It returns `{ promise, resolve, reject }` straight from the standard library. It behaves exactly the same, with no custom class needed.

## Where it fits

**A gate: wait until an event happens.**

```js
const { promise, resolve } = Promise.withResolvers();
button.addEventListener('click', resolve, { once: true });
await promise;
```

**A queue:** each waiter gets its own deferred, and a producer resolves the next one in line.

**A request/response protocol:** keep a map from request IDs to their resolvers. Resolve the matching one when its response arrives, and reject it on timeout. In this case you **must** delete the map entry afterwards. Resolvers left in the map are a memory leak.

**When not to use it:**

- If you were about to write `new Promise(async (resolve) => …)`, that was already wrong. Don't use an async function as the executor.
- Don't use it to wrap callback-style functions that `util.promisify` already handles.

## Errors

If you call `reject` and nobody is awaiting the promise or has attached `.catch`, you get an unhandled rejection, just like any other Promise.

In TypeScript, `Promise.withResolvers<T>()` types `resolve` to accept a `T`.

A polyfill for older runtimes is only a few lines. In Node 22+ and modern browsers, use the built-in method.

## In tests

A deferred is nicer than a boolean flag plus a `setTimeout` loop that keeps checking it. Resolve it when the fake server fires. But still prefer fake timers over a real clock.

## Getting started

Read the examples on MDN. Then, if your project has its own `createDeferred()` helper that does exactly the same thing, delete it.

The language added this helper because everyone was writing the pattern, not because it's a new way of doing concurrency. It's just `new Promise` turned inside out. Use it when the code that resolves the promise lives somewhere else, not as a replacement for straightforward `async/await` code.
