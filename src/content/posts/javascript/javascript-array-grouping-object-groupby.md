---
title: "Object.groupBy and Map.groupBy: Grouping Without the Reduce Ritual"
slug: "javascript-array-grouping-object-groupby"
description: "ES Object.groupBy / Map.groupBy: keyed buckets, insertion order, and when a Map of arrays beats a plain object of arrays."
publishedAt: "2026-09-12"
category: "JavaScript"
tags:
  - JavaScript
  - Arrays
  - ECMAScript
  - Language
sources:
  - title: "Object.groupBy()"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/groupBy"
  - title: "Map.groupBy()"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/groupBy"
---

Grouping an array by a key used to mean writing a `reduce` that builds an object of arrays, with an `||= []` and a `push` for each item. JavaScript now has two built-in functions for this:

- **`Object.groupBy(iterable, fn)`** returns a plain object of arrays. The object has no prototype (more on that below).
- **`Map.groupBy(iterable, fn)`** returns a `Map`. Its keys can be **any** value, including objects and numbers, and they aren't turned into strings.

In both cases, `fn` is called for each item and returns the key that item belongs under.

## Object or Map?

```js
const rows = [
  { type: 'a', n: 1 },
  { type: 'b', n: 2 },
  { type: 'a', n: 3 },
];
const byType = Object.groupBy(rows, r => r.type);
// { a: […], b: […] }  (null prototype)
```

`Object.groupBy` turns every key into a string, because object keys are strings. So `1` and `'1'` end up in the same group. If your keys are numbers or objects, use `Map.groupBy`:

```js
Map.groupBy(points, p => p.bucket);
```

**What "null prototype" means:** the returned object doesn't inherit from `Object.prototype`. So `byType.toString` isn't a built-in method that could clash with a group called `"toString"`. That's a small safety and tidiness win when keys come from user data. Still, prefer `Object.entries` over `for…in` when you loop over it.

## Things to know

- **Any iterable works as input**, not just arrays. A generator can only be read once, though.
- **Keep the callback pure.** Its only job is to pick the key. It isn't a mapping function. If you want to transform and group, transform first (with an array method or an iterator helper), then group.
- **It doesn't sort.** For `Object.groupBy`, groups appear in the order their keys were first seen (following normal object key-order rules). For `Map.groupBy`, groups appear in insertion order. Inside each group, items keep their original order.

## Support and lodash

Lodash's `groupBy` works much like `Object.groupBy`, but with some prototype quirks. The built-in versions mean one less dependency. Use a polyfill for older browsers. In TypeScript, make sure your `lib` setting includes ES2024 (or whichever year your target uses) so the types are available.

## Getting started

Read both MDN pages. The `Map` version is the one people forget when they need to group by a `Date` or a tuple. Then go and delete a 12-line `reduce`. All that boilerplate was never your real logic.
