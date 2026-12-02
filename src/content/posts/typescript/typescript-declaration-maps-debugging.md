---
title: "Declaration Maps: Debugging Through .d.ts Into the TypeScript You Published"
slug: "typescript-declaration-maps-debugging"
description: "declarationMap and sourceMap for libraries: jumping from consumer code to your src, and the publish files you must not forget."
publishedAt: "2026-09-08"
category: "TypeScript"
tags:
  - TypeScript
  - Debugging
  - Libraries
  - Tooling
sources:
  - title: "declarationMap"
    publisher: "TypeScript tsconfig reference"
    url: "https://www.typescriptlang.org/tsconfig/#declarationMap"
  - title: "sourceMap"
    publisher: "TypeScript tsconfig reference"
    url: "https://www.typescriptlang.org/tsconfig/#sourceMap"
---

You publish `dist/index.js` and `dist/index.d.ts`. A user of your library clicks "Go to Definition" and lands in a `.d.ts` file full of types and no actual code. Not very helpful.

The **`declarationMap`** option fixes that. It creates an `index.d.ts.map` file that points from the declaration file back to your original `.ts` source. Set up `"types"` and `"exports"` in `package.json`, and actually **ship** the `.ts` files or the maps in your npm package. Then the editor can jump straight into the real code. That's what makes a well-published library feel as if it's part of your own repo.

## The settings

```json
{
  "compilerOptions": {
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

- **`sourceMap`** is for debugging the JavaScript at **runtime**.
- **`declarationMap`** is for jumping around the **types** in an editor.

You usually want both.

There are two ways to make the source available:

- **`inlineSources`** puts the source code inside the map files, so you don't have to ship the `.ts` files. It makes the package bigger.
- **Ship the source**: use `"files": ["dist", "src"]` with maps that point into `src` using relative paths.

Check the paths. If a map points to `/Users/you/project/src`, you've shipped a path from your own machine. `tsc` uses relative paths when `rootDir` is set, but open the `.map` JSON and check before you publish.

## package.json and exports

- Make sure your `exports` setup doesn't hide the maps. Some setups only list `.js` and `.d.ts` files. Editors will still find a `.d.ts.map` sitting next to its `.d.ts` if the names match.
- Don't leave `*.map` out of the `files` list.
- Maps don't affect runtime, so `sideEffects` and bundler settings don't need to change.

**Monorepos with project references:** declaration maps should point to source inside the same package, not to `../../packages/foo/src`, which won't be in the published tarball. Publish the package the way a user would get it, then test it in a throwaway app using "Go to Definition".

## Privacy

Shipping your source in the maps on public npm means your source is public. For open source, that's usually the point. For private packages, you may want to keep maps internal.

## Getting started

Read the `tsconfig` reference pages for the two map options. Then, from a project that uses your library, jump to one of its functions. If you stop at a `.d.ts` file with no way to reach the source, the map is either missing, pointing to the wrong path, or not published.

Types without navigation give users only half a good developer experience.
