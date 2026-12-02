---
title: "Closures in Real Codebases, Not Just Interview Questions"
slug: "closures-in-real-codebases"
description: "Where closures actually show up in production JavaScript, memoization, private state, React hooks, and the memory leaks they quietly cause."
publishedAt: "2025-06-29"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Closures
  - JavaScript
  - React
  - Memory Management
  - Frontend Engineering
---

Every JavaScript tutorial teaches closures with a counter function that goes up by one each time you call it. That shows how they work, but not why they matter in everyday code.

A **closure** is a function that remembers the variables from the place where it was created, even after that place has finished running. In real codebases, closures are what make memoization work. They gave us private state long before `#private` fields existed. And, less happily, they cause a whole family of stale-data bugs in React.

## Memoization is a closure over a cache

Memoization means remembering a function's results so you don't compute them twice. The simplest version is a function that holds on to a cache variable from the scope around it:

```javascript
function memoize(fn) {
  const cache = new Map();
  return function (...args) {
    const key = JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
}

const expensiveLookup = memoize((id) => db.querySync(id));
```

The function that `memoize` returns keeps a live reference to `cache`, even after `memoize` itself has finished. That's the whole trick. There's no special syntax. It's just a function that outlives the scope it was made in, while still holding on to that scope's variables.

## Private state before `#private` fields

Before classes had real private fields, the "module pattern" used closures to fake privacy. You'll still see it a lot in older code, and in libraries that support older runtimes:

```javascript
function createCounter(start = 0) {
  let count = start;

  return {
    increment: () => ++count,
    decrement: () => --count,
    value: () => count,
  };
}

const counter = createCounter();
counter.increment();
counter.increment();
console.log(counter.value()); // 2, and count is unreachable from outside
```

Nothing outside can touch `count` directly. There's no property on the returned object to read it from. It works just like a `#count` private field, and it's more than a decade older than that syntax.

## Event handler factories

Closures also let you create handlers with built-in parameters, without any extra state:

```javascript
function createRemoveHandler(itemId, onRemove) {
  return function handleClick() {
    onRemove(itemId);
  };
}

items.forEach((item) => {
  const button = document.getElementById(`remove-${item.id}`);
  button.addEventListener('click', createRemoveHandler(item.id, removeItem));
});
```

Each handler remembers its own `itemId`. You don't need a shared variable that changes, or a lookup of a data attribute when the button is clicked.

## Stale closures in React

This is where closures stop being simply handy.

A React function component re-renders by being called again. Each render creates fresh closures over *that render's* props and state. A callback created during one render, for example inside a `useEffect` with an empty dependency array, keeps seeing the variables from the render where it was created. It never sees the newer ones.

```javascript
function Timer({ onTick }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      // This closure captured `count` from the render where the effect
      // ran. It will forever log the same value, not the latest one.
      console.log(count);
      setCount(count + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []); // empty deps: the effect and its closure never get recreated
}
```

There are two fixes:

- Use an updater function, `setCount((c) => c + 1)`. It gets the latest value passed in, so it doesn't need to remember `count` at all.
- Add `count` to the dependency array, so the effect is recreated with a fresh closure after each change.

Once you see that this is a closure problem, not a "React bug", the dependency array starts to make sense instead of feeling like a random lint rule.

## The memory cost

A closure can keep its surrounding scope alive. In practice, if a closure captures one small variable from a scope that also holds a huge array, that array may not be freed until the closure itself is no longer reachable.

This matters most for closures that live a long time:

- event listeners that are never removed,
- timers that are never cleared,
- callbacks stored in module-level caches.

It's rarely worth avoiding closures because of this. But when you're hunting a memory leak, remember that anything a closure can reach counts as still in use.

## A real way this goes wrong

- A loop sets up async handlers that close over `var i` (or a `let` that a bad transpiler turned back into one shared variable). Every handler sees the last index.
- A React effect captures old props because they were left out of the dependency array. The code is valid JavaScript and still wrong for the product.
- A cache of callbacks keeps an entire request object alive through a closure, and memory leaks.

The root problem is lifetime: what the function actually sees versus what you think it saw. Capture only the values you need, pass things in explicitly, and don't keep large objects alive inside long-lived callbacks.

## When not to be clever

- If a named function with parameters would be clearer, use that instead of a clever closure.
- Don't hide global state inside closures just to avoid passing dependencies.

Closures are great for small adapters. For long-lived workers, pass context in explicitly.
