---
title: "WeakMap, WeakRef, and Getting Serious About Memory"
slug: "weakmap-weakref-and-memory-management"
description: "How WeakMap, WeakRef, and FinalizationRegistry actually work, where each one earns its place, and why most of them belong in library code, not app code."
publishedAt: "2025-11-16"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Memory Management
  - JavaScript
  - Performance
  - Node.js
---

Most memory leaks in long-running JavaScript apps aren't exotic. They're usually one of these:

- a `Map` that uses objects as keys and never removes entries,
- an event listener on a DOM node that stays around after the node is removed from the page,
- a cache that grows forever because nobody wrote the code to clear it.

`WeakMap` and its relatives exist to make a whole group of these leaks impossible by design, instead of something you have to remember to clean up.

## Why WeakMap instead of Map

A normal `Map` holds a **strong reference** to every key. If you use an object as a key, the garbage collector can't free that object while the `Map` exists, even if nothing else in your program uses it any more.

For a cache that should live exactly as long as an object does, such as extra data about a DOM element or a request, that's backwards.

A `WeakMap` holds its keys **weakly**. Once nothing else refers to the key object, its entry can be cleaned up along with it.

```javascript
const metadataCache = new WeakMap();

function getMetadata(element) {
  if (!metadataCache.has(element)) {
    metadataCache.set(element, computeExpensiveMetadata(element));
  }
  return metadataCache.get(element);
}

// When `element` is removed from the DOM and has no other references,
// its entry in metadataCache disappears too — no manual cleanup needed.
```

This was also the standard way to fake private fields before the `#field` syntax existed. It's still useful for attaching data to objects you don't control, like third-party class instances, DOM nodes or objects from a plugin API, without changing the object itself and without leaking memory.

The trade-off: a `WeakMap` can't be looped over and has no `size`. That's on purpose. If you could list its keys, you could watch exactly when garbage collection happens, and the spec deliberately prevents that. If you need to loop over entries, use a normal `Map` and write a rule for removing old ones.

## WeakRef and FinalizationRegistry: rarely the right tool

- **`WeakRef`** holds a reference to an object without stopping it from being collected.
- **`FinalizationRegistry`** lets you register a callback that runs after an object has been collected.

They sound perfect for clever caching. In practice, they're a trap for most application code.

```javascript
const registry = new FinalizationRegistry((heldValue) => {
  console.log(`cleaned up: ${heldValue}`);
});

let obj = { data: "large payload" };
registry.register(obj, "obj-label");
obj = null; // eligible for GC, callback may run — eventually, or maybe not soon
```

When the callback runs is entirely up to the engine. It might run milliseconds after collection, or not at all before the program exits. So you can't use it for anything that must happen on time, like closing a file, releasing a lock or flushing a buffer. "Eventually, maybe" isn't something you can build correct code on. The TC39 spec itself advises against relying on finalizers for program logic.

The real uses are narrow:

- debugging and monitoring tools that want to spot leaks,
- low-level library code managing outside resources (WebAssembly memory, native handles), where an *eventual* cleanup is a safety net on top of explicit cleanup, never a replacement for it.

## Check the boring causes first

Before reaching for any of these APIs, check the usual suspects:

1. Event listeners that are never removed when a component is torn down.
2. `setInterval` timers that are never cleared.
3. Closures that keep large objects alive longer than needed.
4. Caches with no size limit and no expiry time.

`WeakMap` fixes the "cache keyed by an object" leak specifically. It won't save you from the other three.

## Examples

- A `WeakMap<object, Metadata>` stores extra data for DOM nodes without stopping them being freed once they're gone.
- A library uses a `WeakMap` to keep private data about objects it doesn't own.
- A `FinalizationRegistry` logs, for diagnostics only, when a cache entry is collected. Never for business logic.
- A `WeakRef` to a large image bitmap: if `deref()` returns `undefined`, fetch the image again.

## Common mistakes

- Using strings as `WeakMap` keys. That isn't allowed. Keys must be objects.
- Expecting garbage collection to happen at a predictable time.
- Using `FinalizationRegistry` to close sockets. It's too late and unreliable.
- Keeping a strong reference somewhere else, so the `WeakMap` entry never goes away and looks like a leak.
- Storing `WeakRef`s in a normal `Map` and never removing the empty ones. The `Map` still grows.
- Tests that rely on `WeakRef` behaviour, which then fail on machines with a different heap size.

## When not to use them

- If you control the object's lifetime, a normal `Map` with an explicit `delete` is clearer.
- Don't use `WeakRef` to "fix" a leak you haven't profiled.
- `WeakMap` is the wrong tool for an LRU cache of strings.
- `FinalizationRegistry` is not a destructor.
- In WebAssembly linear memory, JavaScript weak references won't free WebAssembly allocations.
- To cancel requests, abort them and drop the closures instead.
