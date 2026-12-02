---
title: "Declaration Files and Publishing Types Other People Will Actually Use"
slug: "declaration-files-and-publishing-types"
description: "How .d.ts files, module augmentation, and package.json exports maps work together, and the mistakes that quietly break your library's consumers."
publishedAt: "2026-01-25"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Declaration Files
  - Package Publishing
  - Node.js
---

Publishing a package whose JavaScript works is the easy part. Publishing one whose types work for *every* user is where most libraries quietly fail. Your users might load it as ESM or CommonJS, through a bundler, with Node's own module resolution, or in a monorepo with `paths` aliases.

When it goes wrong, nothing crashes. TypeScript just falls back to `any` somewhere, and nobody notices until a user opens an issue.

Type information for JavaScript lives in **declaration files**, which end in `.d.ts`. They describe the types without containing any running code.

## Write them by hand, or generate them?

For a library with a public API you control closely, generate the declarations from your source with `tsc --declaration`. It's almost always the right call. Generated files stay in sync automatically. Hand-written `.d.ts` files drift the moment someone changes a function signature and forgets to update the matching file.

```typescript
// tsconfig.json
{
  "compilerOptions": {
    "declaration": true,
    "declarationMap": true,
    "outDir": "dist"
  }
}
```

Library authors should also turn on `declarationMap`. It lets your users' editors jump to your real `.ts` source instead of the flattened `.d.ts`, which makes debugging your library from the outside far less painful.

Hand-written declarations still have their place: adding types to an untyped JavaScript dependency, or describing non-TypeScript files that your build handles, like CSS modules and SVGs.

```typescript
// css-modules.d.ts
declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}

declare module "*.svg" {
  import type { FC, SVGProps } from "react";
  const Component: FC<SVGProps<SVGSVGElement>>;
  export default Component;
}
```

## Module augmentation

Sometimes you need to add to a type from a library you don't own, for example adding a `user` property to Express's `Request`. Don't redefine the whole thing. **Augment** the library's module instead:

```typescript
import "express";

declare module "express" {
  interface Request {
    user?: { id: string; role: string };
  }
}
```

This merges your addition into the existing `Request` interface instead of replacing it, so the rest of Express's types stay intact.

One catch: the file must actually be part of your compilation. A stray `.d.ts` file that nothing imports, and that isn't covered by `include` in `tsconfig.json`, silently does nothing.

## Getting `exports` and types right in package.json

This is where most publishing mistakes happen. If your package supports both ESM and CommonJS, each condition in the `exports` map needs its own `types` entry. And `types` must come **first**, before `import` and `require`, because the order matters:

```json
{
  "name": "my-lib",
  "exports": {
    ".": {
      "types": {
        "import": "./dist/esm/index.d.ts",
        "require": "./dist/cjs/index.d.cts"
      },
      "import": "./dist/esm/index.js",
      "require": "./dist/cjs/index.cjs"
    }
  }
}
```

Two common breakages to check before you publish:

- **No `types` in the `exports` map at all.** Older setups used the top-level `"types"` field in `package.json`. But that field is ignored for subpaths, and resolvers may ignore it completely once `exports` exists. If you have an `exports` map, every entry point needs its own `types` condition.
- **Leaking a type users can't name.** If you don't write a public function's return type yourself, TypeScript may infer something like an instance of a private internal class. Users then get a type they can't import, or errors about types they have no way to reference. Write explicit return types for everything in your public API. Inference is great inside your code, and risky at the boundary you don't control.

Test the published output before shipping. Run `npm pack`, then install the resulting tarball in a throwaway project. `npm link` and local monorepo setups hide `exports` map bugs that only show up when someone installs your package for real.

## An example setup

- `package.json` has `"types": "./dist/index.d.ts"`, plus an `exports` map with `types` and `import` conditions.
- The `.d.ts` files ship next to the ESM files.
- `typesVersions` is used only if you must support old TypeScript versions.
- CI has a sample consumer project that runs `npm pack` and compiles against the result.
- Only the public API's types are exported. Internals stay private.

For a package that ships both CJS and ESM, the `exports` map points at `.d.cts` and `.d.ts` files correctly, so `moduleResolution: bundler` works.

## Common mistakes

- Publishing type files that import `.ts` source paths.
- No `types` in `exports`, so Node 20 resolution fails.
- Using `export =` in an ESM-only package.
- Version mismatch: types for v3 shipped alongside the v4 runtime.
- A global `declare module` that overrides users' own modules.
- Building the library with `noImplicitAny` off, so `any` leaks into the published types.
- Forgetting to include the `.d.ts` files in the `files` list in `package.json`.

## When you don't need this

- Apps don't need to publish declarations.
- Don't hand-write `.d.ts` files for your own TypeScript source. `declaration: true` is the tool for that.
- DefinitelyTyped (`@types/...`) is for packages you don't own.
- For a JSON API, generating types from an OpenAPI spec beats shipping a types-only package.
- If all the users of your code are inside the same repo, TypeScript project references beat publishing types to npm.
