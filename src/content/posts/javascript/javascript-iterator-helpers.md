---
title: "JavaScript Iterator Helpers: map/filter/take on Iterators Without Arrays"
slug: "javascript-iterator-helpers"
description: "ECMAScript iterator helpers: lazy map and filter on iterators, why they are not Array extras, and the prototype they live on."
publishedAt: "2026-09-10"
category: "JavaScript"
tags:
  - JavaScript
  - Iterators
  - ECMAScript
  - Language
sources:
  - title: "Iterator Helpers proposal"
    publisher: "TC39"
    url: "https://github.com/tc39/proposal-iterator-helpers"
  - title: "Iterator.prototype"
    publisher: "MDN"
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Iterator"
---

Arrays have `.map`, but it builds a whole new array every time. **Iterators**, the objects that power `for…of`, hand out values one at a time when asked. That's useful, but they used to be awkward to chain together.

**Iterator helpers** fix that. They're a newer JavaScript feature, now shipping in modern engines, that adds these methods to every iterator (on `Iterator.prototype`):

`.map`, `.filter`, `.take`, `.drop`, `.flatMap`, `.reduce`, `.toArray`, `.forEach`, `.some`, `.every` and `.find`.

The key point is that they're **lazy**. `iter.map(f).take(3)` only asks for three values. It never touches the rest, even if the source is an endless generator.

## Not a replacement for array methods

```js
function* nums() { for (let i = 0; ; i++) yield i; }
const firstEvens = nums().filter(n => n % 2 === 0).take(5).toArray();
```

`nums()` never ends. Calling `.toArray()` without a `.take` first would hang forever.

Helpers return **iterators**, not arrays, until you finish with something like `.toArray()`. Spreading with `[...helper]` also reads everything at once.

To get an iterator from an array, use `Iterator.from(array)` or `array.values()`. But don't turn a big array into an iterator just to `.map` it if you wanted a new array anyway. `Array.prototype.map` is fine for that.

There's a separate article on iterators and generators. This one is just about the **helper methods**.

## Which objects get the helpers

The methods live on `Iterator.prototype`. So:

- Objects that are *iterable* (they have `Symbol.iterator`) but aren't iterators themselves don't get `.take`. Wrap them with `Iterator.from` first.
- Your own iterators get the helpers for free if they inherit from `Iterator.prototype` properly.
- Generators return generator objects, which are iterators, so the helpers just work.

**Cleanup:** if you `break` out of a `for` loop over a mapped iterator, the helpers pass the `return()` call through to the source, so it can clean up. If you write iterator wrappers by hand, implement `return` too.

## Support

Check your browser support baseline. Older browsers need a polyfill, from `core-js` or a ponyfill. TypeScript types arrived as the ES and DOM `lib` versions caught up, so you may need a newer `lib` setting.

## Getting started

Read the examples in the proposal and MDN's `Iterator` page. Then find a `for` loop that pushes into an array only to `.slice(0, 5)` at the end, and replace it with `.take(5).toArray()`.

Laziness is the whole point. The familiar method names tempt you to use them like lodash on an endless stream, so always remember to stop the sequence.
