---
title: "TypeScript const Type Parameters: Inference That Stays Literal"
slug: "typescript-const-type-parameters"
description: "const type parameters (TypeScript 5.0): when T extends readonly any[] infers tuples of literals, and how that replaces as const on every call."
publishedAt: "2026-09-05"
category: "TypeScript"
tags:
  - TypeScript
  - Generics
  - Inference
  - Types
sources:
  - title: "const Type Parameters"
    publisher: "TypeScript 5.0 release notes"
    url: "https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#const-type-parameters"
  - title: "TypeScript Handbook: Generics"
    publisher: "TypeScript"
    url: "https://www.typescriptlang.org/docs/handbook/2/generics.html"
---

Putting `as const` on an object tells TypeScript to keep its exact literal types. Without it, `{ method: 'GET' }` becomes `{ method: string }` when you pass it into a generic function. TypeScript "widens" the exact value `'GET'` to the general type `string`.

**const type parameters**, written `<const T>`, tell the compiler to infer that argument *as if* the caller had written `as const`. Route builders, CSS token maps and config helpers get exact keys and values, without asking every caller to remember `as const`.

The article on the `satisfies` operator covers one half of this "don't widen my types" problem. This article covers the generic-function half.

## The widening problem

Without `const`:

```ts
function makeEnum<T extends Record<string, string>>(o: T) {
  return o;
}
const E = makeEnum({ A: 'a' });
// without const T, T is { A: string }
```

With `const`:

```ts
function makeEnum<const T extends Record<string, string>>(o: T) {
  return o;
}
const E = makeEnum({ A: 'a' });
// T is { readonly A: "a" }
```

Use `<const T>` when the result should keep the exact keys and values. Leave it off when you *want* widening, for example when the function should accept any string.

Pairing `const T` with a constraint that's too loose can still surprise you. Constrain it to something like `readonly unknown[]` or a specific shape.

## Tuples and rest parameters

`function tuple<const T extends readonly unknown[]>(...args: T): T` infers `[1, 'x']`, not `(number | string)[]`. That's how typed SQL fragment helpers and path builders keep track of exactly what you passed in.

The inferred types are `readonly`, so calling `.push` on them may be rejected. That's a feature, not a bug.

Don't put `const` on every generic, though. Inference can become too strict and break callers who pass in a `string` variable rather than a literal. If you need to support both, offer two overloads.

## For library authors and users

If you write a builder API, `const` type parameters mean fewer docs saying "remember to pass `as const`." If you use a library and inference suddenly gives you readonly tuples, this feature is why.

## Getting started

Read the examples in the TypeScript 5.0 release notes. Then find one helper whose docs tell callers to use `as const`, and add `const` to its type parameter instead. The type parameter now does the documenting.
