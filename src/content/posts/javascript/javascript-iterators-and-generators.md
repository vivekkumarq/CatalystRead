---
title: "Iterators and Generators: The Machinery Behind for...of"
slug: "javascript-iterators-and-generators"
description: "How the iterator protocol and generator functions work under the hood, and where they solve real problems like pagination and lazy sequences."
publishedAt: "2025-08-24"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Generators
  - Iterators
  - JavaScript
  - Async/Await
  - Data Structures
---

`for...of`, the spread syntax (`...`), array destructuring and `Array.from` all rely on the same rule underneath: the **iterator protocol**.

Most engineers use it every day without ever writing one. That's fine until you need your own object to behave like a built-in collection. Then knowing the protocol is the difference between a clean five-line solution and fighting the language.

## The protocol

There are only two parts:

1. An object is **iterable** if it has a method at `Symbol.iterator` that returns an iterator.
2. An **iterator** is an object with a `next()` method that returns `{ value, done }`.

That's the whole contract.

```javascript
const range = {
  from: 1,
  to: 5,
  [Symbol.iterator]() {
    let current = this.from;
    const last = this.to;
    return {
      next() {
        return current <= last
          ? { value: current++, done: false }
          : { value: undefined, done: true };
      },
    };
  },
};

console.log([...range]); // [1, 2, 3, 4, 5]
for (const n of range) console.log(n);
```

Once an object follows this rule, it works with everything that reads iterables: `for...of`, spread, `Array.from` and destructuring. None of them need to know anything about `range` itself. That's the benefit of a protocol over inheritance: both sides only need to agree on the shape.

## Generators: the same protocol, written the easy way

Writing an iterator by hand means tracking your position between calls yourself. That gets painful fast for anything more complex than counting numbers.

**Generator functions** (written `function*`) track it for you. Each `yield` pauses the function and hands out a value. The next call to `next()` resumes exactly where it left off.

```javascript
function* range(from, to) {
  for (let i = from; i <= to; i++) {
    yield i;
  }
}

for (const n of range(1, 5)) console.log(n);
```

Calling a generator function returns an iterator. So you can make any object iterable just by writing `[Symbol.iterator] = function* () { ... }`, instead of writing a `next()` method by hand.

## Lazy and endless sequences

A generator only works out the next value when it's asked for one. That means it can represent sequences that would be impossible to build all at once:

```javascript
function* naturalNumbers() {
  let n = 1;
  while (true) yield n++;
}

function* take(iterable, count) {
  let i = 0;
  for (const value of iterable) {
    if (i++ >= count) return;
    yield value;
  }
}

console.log([...take(naturalNumbers(), 5)]); // [1, 2, 3, 4, 5]
```

`naturalNumbers()` never ends on its own. But no work is wasted on values nobody asked for: `take` pulls exactly five and stops. This is the practical payoff. You can build pipelines of lazy steps, like chaining array methods, without creating an array at every step.

## Where it pays off in real code

The most common real use I've shipped is reading a paginated API, where a generator hides the pages from the caller completely:

```javascript
async function* fetchAllPages(url) {
  let nextUrl = url;
  while (nextUrl) {
    const res = await fetch(nextUrl);
    const page = await res.json();
    yield* page.items;
    nextUrl = page.nextUrl;
  }
}

for await (const item of fetchAllPages('/api/orders')) {
  process(item);
}
```

`async function*` combines generators with promises. `for await...of` pulls one item at a time, and only fetches the next page when the caller asks for more. The caller never sees `nextUrl`, cursors or page boundaries. They just loop over items.

Node streams and many database cursors work this way inside, so understanding generators makes those APIs much less mysterious.

A bit of history: before `async/await` existed, libraries like `co` used this same pause-and-resume trick to imitate async functions. A driver function fed each result back in with `.next(value)`. Worth knowing if you meet that pattern in older code.

## A real way this goes wrong

- A generator is used as an event bus. Nobody remembers to stop it properly, so the cleanup in its `finally` block never runs and a socket stays open.
- An iterator is read twice. The second read gets nothing, because iterators can only be used once.
- An endless generator is spread into an array, and the program runs out of memory.

The root mistake is treating an iterator like a collection. Remember: iterators are one-shot, clean up explicitly, and always set a limit.

## When not to use generators

- For a simple transformation of an array, `.map` is clearer.
- Don't hide your control flow in a maze of `yield*` calls.

Use generators for lazy sequences and step-by-step parsers that you can test.
