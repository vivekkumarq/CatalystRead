---
title: "Enums vs Union Types in TypeScript Libraries: What You Emit Is the API"
slug: "typescript-enums-vs-unions-in-libraries"
description: "Numeric enums, const enums, and string unions: tree-shaking, isolatedModules, and why published .d.ts should usually avoid open-ended enums."
publishedAt: "2026-09-07"
category: "TypeScript"
tags:
  - TypeScript
  - Libraries
  - Enums
  - API Design
sources:
  - title: "Enums"
    publisher: "TypeScript Handbook"
    url: "https://www.typescriptlang.org/docs/handbook/enums.html"
  - title: "const assertions"
    publisher: "TypeScript Handbook"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-4.html#const-assertions"
---

A TypeScript **enum** creates real JavaScript code when compiled. The exception is `const enum`, which is inlined, but that breaks `isolatedModules` unless you preserve it. A **string union**, like `'idle' | 'ready'`, disappears completely when compiled.

In your own application, choosing between them is mostly taste. In a **library**, it affects bundle size, how fast things compile, and whether people using Babel can import your enum at all.

## Use unions for a fixed set of strings

```ts
export type Status = 'idle' | 'loading' | 'error';
export const STATUSES = ['idle', 'loading', 'error'] as const;
```

What you get:

- Users get autocomplete.
- You can loop over `STATUSES` at runtime if you need to.
- There's no reverse mapping, and no `Status.Idle` object at runtime unless you add the array.
- Unused code can be removed by the bundler (tree-shaking).
- `isolatedModules` is happy.

**Numeric enums** with reverse mappings (where `Color[0] === 'Red'`) compile to the worst output: an object built inside an immediately-invoked function. They also compare loosely with numbers coming from APIs.

If you need numbers, use a union of numbers, or a `const` object:

```ts
export const Color = { Red: 0, Blue: 1 } as const;
export type Color = (typeof Color)[keyof typeof Color];
```

That gives you the enum pattern without the enum syntax.

## When an enum is the honest choice

An enum makes sense when you really need a runtime object *and* you control the compiler settings of everyone who uses it. Even then:

- **String enums** (`enum E { A = 'A' }`) are clearer than numeric ones.
- **`const enum`** needs `preserveConstEnums`, or it breaks tools that compile one file at a time. Many libraries ban it.
- **Bit flags**: don't use enums as bit flags unless you document it. Unions of numbers don't combine with bitwise OR as neatly, but that's rarely a real need.

## What users see in your .d.ts

If you export an enum, users see a runtime export.

Think about versioning too. Adding a new member to a union breaks any user code that handles every case exhaustively. Adding a member to an enum does the same. Document this.

In apps, a `const` object plus `satisfies Record<string, …>` keeps a single source of truth.

## Getting started

Read the TypeScript handbook's section on enum pitfalls, especially `const enum` and `isolatedModules`. Then look in your library's `dist` folder. If there's a whole enum object in the bundle just for two string constants, you paid for syntax. Replace it with a union and a `const` array. The `.d.ts` will be smaller and your bundler will thank you.
