---
title: "Conditional and Mapped Types: Building Your Own Utility Types"
slug: "conditional-and-mapped-types-in-typescript"
description: "Partial, Pick, and Readonly aren't compiler magic, learn the conditional and mapped types they're built from, and use them to write your own."
publishedAt: "2025-07-13"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - Conditional Types
  - Mapped Types
  - TypeScript
  - Type Safety
---

TypeScript's built-in utility types, like `Partial`, `Pick` and `Readonly`, aren't compiler magic. They're written in ordinary TypeScript, using two features you can use yourself:

- **conditional types**, which choose between types, and
- **mapped types**, which transform every property of a type.

Once you see how `Partial<T>` is really built, writing your own utility types for your codebase stops feeling like wizardry.

## Conditional types: an if statement for types

A conditional type picks one of two types, depending on whether one type fits into another. It reads like the `? :` ternary operator:

```typescript
type IsString<T> = T extends string ? true : false;

type A = IsString<"hello">; // true
type B = IsString<42>;      // false
```

It gets really useful with `infer`, which lets you pull a type *out* of a bigger type, not just test it:

```typescript
type UnwrapPromise<T> = T extends Promise<infer U> ? U : T;

type C = UnwrapPromise<Promise<number>>; // number
type D = UnwrapPromise<string>;          // string
```

`infer U` means "whatever type is in this spot, call it `U` and give it to me." That's how the built-in `Awaited<T>` works. It's also the trick for getting a function's return type, or the type of an array's items.

### Distribution over unions

Conditional types automatically apply to each member of a union separately. This surprises people the first time:

```typescript
type ToArray<T> = T extends unknown ? T[] : never;

type Result = ToArray<string | number>; // string[] | number[], not (string | number)[]
```

Each member of the union is checked on its own, then the results are joined back into a union. If you don't want that, wrap both sides in brackets: `[T] extends [unknown] ? T[] : never` turns distribution off.

## Mapped types: change every key at once

A mapped type goes through every key of an existing type and applies the same change to each one:

```typescript
type MyPartial<T> = {
  [K in keyof T]?: T[K];
};

type MyReadonly<T> = {
  readonly [K in keyof T]: T[K];
};
```

That really is the whole implementation of `Partial` and `Readonly`. `[K in keyof T]` is the type-level version of a `for...in` loop over the keys.

## Using both: a real utility type

A "deep readonly" type, which locks nested objects all the way down and not just the top level, needs both features together:

```typescript
type DeepReadonly<T> = T extends object
  ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

interface Config {
  name: string;
  server: { host: string; port: number };
}

type FrozenConfig = DeepReadonly<Config>;
// server.host is now readonly too, not just server itself
```

The conditional part (`T extends object ? ... : T`) stops the recursion when it reaches a primitive like a string or number. The mapped part does the actual change at each level.

## Renaming keys

Since TypeScript 4.1, a mapped type can rename keys as it goes, using `as`:

```typescript
type Getters<T> = {
  [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K];
};

type UserGetters = Getters<{ name: string; age: number }>;
// { getName: () => string; getAge: () => number }
```

This is where mapped types meet template literal types. It's good to know it exists, but only use it when your codebase really needs generated shapes like this, not as your normal way of writing interfaces.

Once these two features click, most "how do I express this type?" questions in code review stop being blockers. You extend an existing utility type, or write a five-line one for the shape you actually have, instead of reaching for `any` because the built-ins don't quite fit.

## More examples

- `type OptionalNullable<T> = { [K in keyof T]: T[K] | null }`: every field can be `null`, which is different from `Partial`, where every field can be missing.
- A `DeepReadonly<T>` that recurses into plain objects but stops at built-ins like `Date`.
- A data-only view that drops all methods, by filtering keys with `as`: `{ [K in keyof T as T[K] extends Function ? never : K]: T[K] }`. Mapping a key to `never` removes it.

Test your utility types with `Expect<Equal<..., ...>>` checks in a types test file. Don't rely only on hovering in the editor.

## Common mistakes

- Distributing over a union by accident and ending up with `never`.
- Mapped types that drop `readonly` or optional (`?`) modifiers unless you copy them across.
- Recursing into `Date` or arrays when you didn't mean to.
- Very slow type checking from nested mapped and conditional types over large unions.
- Forgetting that `keyof` of a union gives only the keys *shared* by every member.
- Using `any` inside a mapped type, which spreads to everything it produces.

## When not to use them

- If a runtime function or code generation can do the job, that's better than 40 lines of type gymnastics.
- Don't map every JSON field into a branded type.
- `Pick` and `Omit` already exist in the standard library. Use them.
- When the type checker slows down, simplify your model.
- Mapped types can't validate data at runtime. Pair them with a library like zod for that.
- If you publish a library, avoid mapped types that are inconsistent about `undefined` versus optional properties.
