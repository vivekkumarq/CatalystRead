---
title: "moduleResolution: bundler, What TypeScript Checks When Vite Is the Compiler"
slug: "typescript-module-resolution-bundler"
description: "bundler resolution, extension requirements, package.json exports, and the mismatch between tsc and esbuild that still ships a broken import."
publishedAt: "2026-09-06"
category: "TypeScript"
tags:
  - TypeScript
  - Modules
  - Bundlers
  - Tooling
sources:
  - title: "Module Resolution"
    publisher: "TypeScript Handbook"
    url: "https://www.typescriptlang.org/docs/handbook/modules/reference.html"
  - title: "moduleResolution bundler"
    publisher: "TypeScript 5.0 notes"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#--moduleresolution-bundler"
---

**Module resolution** is how TypeScript works out which file an `import` points to. The `moduleResolution` setting picks the rules, and the right choice depends on what actually runs your code.

- **`"node10"`** (the old `"node"`) doesn't understand the `"exports"` field in `package.json` the way modern Node does.
- **`"nodenext"`** follows Node's ES module rules strictly, including **file extensions** on relative imports.
- **`"bundler"`** is for apps built with Vite, webpack or esbuild. It understands `exports` and allows relative imports without extensions, because the bundler will resolve them. It doesn't pretend `tsc` is producing JavaScript that Node can run directly.

## Match the runtime you actually have

- **A Vite single-page app:** use `moduleResolution: "bundler"` with `module: "esnext"`, or whatever the CLI sets up for new apps.
- **A library you publish to npm for Node:** use `"nodenext"`, and include `.js` extensions in relative imports so the emitted JavaScript runs. Bundler mode doesn't do this for you.
- **Packages that ship both formats** are where the real pain is.

```json
{
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "verbatimModuleSyntax": true
  }
}
```

If a dependency has an `exports` map, TypeScript will refuse imports that Node would also refuse, like `#internal` paths.

If your bundler is more permissive than `tsc`, run `tsc --noEmit` in CI as the source of truth for types, and let the bundler be the source of truth for runtime. Then make the two agree.

## Extensions and type-only imports

- **`verbatimModuleSyntax` and `isolatedModules`** require you to write `import type` where needed. Tools like Babel and esbuild strip types one file at a time, so they need to know which imports are only types.
- **Importing `.ts` extensions:** bundler mode still expects you not to, unless your bundler config allows it (or you turn on the matching Vite option).
- **Path aliases** (`paths` in `tsconfig`) must also be set up in the bundler config. If `tsc` understands `@/foo` but Vite doesn't, you get a green type check and a red build.

## Project references

Project references work fine with bundler mode for apps. Just don't use bundler resolution by accident in a package of Node scripts that run directly.

## Getting started

Read the resolution table on the TypeScript modules reference page. Then run `tsc --traceResolution` on one import that's failing, to see exactly how TypeScript looked for it.

The resolution mode you choose acts like a lie detector for `exports`. If Vite builds and `tsc` fails, you're about to ship a path only the bundler understood, or you forgot to run a `noEmit` type check in CI. Set up both.
