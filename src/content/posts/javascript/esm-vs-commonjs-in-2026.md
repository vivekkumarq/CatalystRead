---
title: "ESM vs CommonJS in 2026: What Actually Matters Now"
slug: "esm-vs-commonjs-in-2026"
description: "A practical look at where ESM and CommonJS interop still breaks in 2026, and how to pick a module format for a new library or app without regret."
publishedAt: "2025-10-19"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - ESM
  - Node.js
  - JavaScript
  - Frontend Engineering
---

JavaScript has two module systems:

- **CommonJS (CJS)**: the older Node style, with `require()` and `module.exports`.
- **ES modules (ESM)**: the modern standard, with `import` and `export`.

The fight between them is mostly over, but it left scars. Node has supported ESM natively for years and most major frameworks use it by default. Yet dual-package problems, half-migrated dependency trees and `require()` of ESM still turn up in real incident reports.

If you're starting a new package or app in 2026, the question isn't "which format is better?" It's "which format gives my users the fewest ways to shoot themselves in the foot?"

## The dual-package hazard is still here

Some packages ship both a CJS build and an ESM build. Node picks one based on how the user imports it.

The problem: if your library keeps state at module level (a cache, a singleton, a registry), and an app ends up loading *both* builds, it gets two separate copies of that state that don't know about each other. That can happen when the app imports one build directly and another dependency imports the other build. This is still the most common cause of "it works on its own but not in my app" bug reports for library authors who ship both.

```javascript
// package.json for a dual-format library
{
  "name": "my-lib",
  "type": "module",
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    }
  },
  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs"
}
```

If your library has no shared mutable state, shipping both is safe. If it has any, even something as harmless-looking as a `WeakMap` cache, pick one format and stop trying to please everyone.

## Mixing the two still has sharp edges

**Calling `require()` on an ES module** works in current Node, but only for modules that are synchronous and have no side effects. It fails as soon as the module uses top-level `await`, or has certain kinds of circular dependencies.

**Calling `import` on a CommonJS module** from ESM is more forgiving. Node creates a default export for you, and tries to work out the named exports by reading the code. That guesswork isn't perfect, especially when `module.exports` properties are added dynamically.

```javascript
// Works: importing CJS from ESM
import pkg from "legacy-cjs-package";
const { doThing } = pkg;

// Fragile: named import depends on static analysis succeeding
import { doThing } from "legacy-cjs-package"; // may be undefined
```

The safe default when using an old CJS package from ESM: import the default export and pull out what you need yourself. Don't rely on named imports resolving correctly.

## Bundlers still disagree with Node

Webpack, esbuild and Rollup each have their own way of handling the boundary between CJS and ESM. They don't all match what Node does at runtime, especially around the `__esModule` flag and how a CJS module's `exports.default` is treated.

So code that behaves the same under `node` and under your bundler's dev server can behave differently after a build step with different settings. If you maintain a library, test it with Node's own loader *and* with whatever bundler most of your users use. One working doesn't prove the other does.

## What to do for a new project

**A new app:** use `"type": "module"` and don't look back. Almost every actively maintained dependency supports ESM in 2026. You get top-level `await`, better tree-shaking (removing unused code), and no more `__dirname` confusion once you use `import.meta.url`.

**A new library for wide use:** publish ESM only, unless you have real evidence that a meaningful share of your users are stuck on old CJS-only tools. Shipping both formats is ongoing maintenance and a source of bugs. Only do it once you've measured the demand, not just in case.

## An example setup

- The library uses `"type": "module"` and an `exports` map for `import`. Add a thin CJS wrapper only if you really must.
- Newer Node versions may let you `require()` ESM, but test both ways anyway.
- The app is ESM-only, run with `node --experimental-strip-types` or a bundler.
- In TypeScript, use `"moduleResolution": "bundler"` for the app and `"Node16"` for the library.
- CI runs a quick test import with `node --input-type=module`.

## Common mistakes

- Dual packages that fake ESM with an `esm.mjs` file that imports CJS, which then imports ESM again, creating a cycle.
- Using `__dirname` in ESM instead of `import.meta.filename`.
- Confusion over default imports, where you end up needing `mod.default`.
- TypeScript's `esModuleInterop` hiding a problem that only fails at runtime.
- An `exports` map with no `require` condition.
- Jest configs stuck on CJS. A package marked `"type": "module"` whose tests run in CJS Jest without a transform will throw when it hits `require` of ESM.
- Shipping `"type": "module"` with `.js` files that still use `require`.
- A broken `exports` map, so bundlers load the CJS file in the browser while Node loads a different file, splitting a singleton in two.

The fix is to get the `exports` map right, have one module graph per environment, test both, and avoid dual packages unless you truly need them.

## When not to bother

- A 50-line CLI already written in CJS doesn't need a conversion project.
- Don't try to rewrite the internals of a framework like Next.js.
- Bundled browser apps already flatten modules, so the dual-package problem is mostly about Node libraries.
- Avoid "universal" packages that use `eval` to detect which module system they're in.
- If all your users use bundlers, ship ESM only.
- If you fully control the app, pick ESM. Keep CJS only at the edges you can't leave yet.
