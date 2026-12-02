---
title: "Proxy and Reflect: Practical Metaprogramming in JavaScript"
slug: "proxy-and-reflect-use-cases"
description: "Real-world Proxy traps for validation, reactivity, and guardrails, plus why Reflect exists and when skipping it silently breaks your object."
publishedAt: "2025-09-21"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Proxy
  - Metaprogramming
  - JavaScript
  - Reactivity
  - Frontend Engineering
---

`Proxy` has a reputation as an exotic feature you'll rarely need. In fact, it powers Vue 3's entire reactivity system, and it turns up often in validation layers, ORMs and API client libraries.

If you've ever wondered how Vue knows which component to re-render when you change a plain object with `state.count++`, the answer isn't magic. It's a `Proxy` with a `set` trap.

## What a Proxy does

A `Proxy` wraps an object, called the **target**, and lets you step in on basic operations: reading a property, writing one, deleting one, or checking it with `in`. You do this with a handler object full of **trap** functions. Anything you don't trap passes straight through to the target unchanged.

```javascript
const user = { name: 'Priya', age: 29 };

const guarded = new Proxy(user, {
  set(target, prop, value) {
    if (prop === 'age' && typeof value !== 'number') {
      throw new TypeError('age must be a number');
    }
    target[prop] = value;
    return true;
  },
});

guarded.age = 30;      // fine
guarded.age = 'old';   // throws TypeError
```

This is the cleanest way to enforce rules on a plain object without writing a getter and setter for every field. One trap covers every property, including ones added later.

## Reactivity: how Vue-style tracking works

Vue 3 uses this pattern, and so, in spirit, do libraries like MobX and Valtio:

- a `get` trap records "this property was read during this render",
- a `set` trap triggers a re-render for everything that read it.

```javascript
function reactive(target, onChange) {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      track(obj, prop); // record dependency
      return Reflect.get(obj, prop, receiver);
    },
    set(obj, prop, value, receiver) {
      const result = Reflect.set(obj, prop, value, receiver);
      onChange(prop, value); // notify subscribers
      return result;
    },
  });
}
```

To the rest of your code, the state object looks and behaves exactly like a plain object. `state.count++` just works. But every read and write is quietly being recorded.

That's why Vue 3 moved away from Vue 2's `Object.defineProperty` approach. With a Proxy, you don't need to know the property names in advance, and changes to array indexes and `length` are caught correctly too.

## Why use Reflect?

Every trap above calls the matching `Reflect` method instead of working on `target` directly. It's tempting to skip this, because `target[prop] = value` looks the same as `Reflect.set(obj, prop, value, receiver)`. But it isn't the same once inheritance is involved.

The `receiver` argument keeps `this` pointing at the right object, the one the code actually called. That matters when the proxy is used as another object's prototype.

```javascript
const base = new Proxy(
  {},
  {
    get(target, prop, receiver) {
      // Wrong: uses `target` as `this`, breaking getters defined
      // on objects that inherit from this proxy.
      // return target[prop];

      // Right: forwards the original receiver.
      return Reflect.get(target, prop, receiver);
    },
  }
);
```

Without `Reflect`, a getter further up the prototype chain that uses `this` will get the wrong object. That bug only shows up once someone extends or inherits from your proxied object, which is exactly the kind of bug that slips through code review and appears three months later.

## Other useful traps

- **`has`** catches the `in` operator. Useful for hiding internal fields from feature checks.
- **`deleteProperty`** lets you block or log deletions.
- **`apply`** and **`construct`** let you proxy functions and classes. That's how some mocking libraries watch calls without changing the original function.

An object with a default value for missing keys is a one-liner with a `get` trap:

```javascript
const withDefault = (obj, fallback) =>
  new Proxy(obj, { get: (t, p) => (p in t ? t[p] : fallback) });
```

The common thread: `Proxy` is worth its complexity when you need one rule to apply to *every* property of an object. If you only need special behaviour on one or two known fields, a normal getter or setter is simpler and faster. Save `Proxy` for when the set of properties is dynamic or unknown in advance.

## A real way this goes wrong

- A reactive Proxy wraps a DOM node and intercepts too much. Then `console.log` triggers getters that call themselves in a loop.
- A validation Proxy throws when you read a missing key, which breaks `JSON.stringify`.

The root problem is putting a leaky layer over objects that expect to be plain data. Proxy your own data, not built-in host objects like DOM nodes, and keep the traps small.

## When not to use Proxy

- For one field, use a getter.
- It's a poor choice for a public API, because proxies change object identity and can behave oddly when serialized.

Use it for instrumentation and reactive libraries with good tests, not for everyday domain objects.
