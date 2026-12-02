---
title: "TypeScript Generics: From First Principles to Real Constraints"
slug: "typescript-generics-from-basics-to-constraints"
description: "Generics keep the type information any throws away, how to write them, constrain them with extends, and know when a plain union is the better call."
publishedAt: "2025-06-15"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - Generics
  - TypeScript
  - Type Safety
  - Frontend Engineering
---

Every TypeScript codebase has at least one function that returns `any`, because writing the generic version felt like overkill. Then a caller passes the wrong shape, nothing catches it until runtime, and someone spends an afternoon in the debugger discovering that `data.user.id` was a string, not a number.

**Generics** exist to prevent exactly that. They let a function or type stay flexible about *which* type it works with, without forgetting what that type is.

## The problem with any

Take a simple cache getter:

```typescript
function getFromCache(key: string): any {
  return cacheStore[key];
}

const user = getFromCache("user:42");
user.nonExistentMethod(); // compiles, blows up at runtime
```

It's reusable, since it works for any value in the cache. But it throws away everything the caller knows about the value. A generic version keeps that information:

```typescript
function getFromCache<T>(key: string): T | undefined {
  return cacheStore[key] as T | undefined;
}

const user = getFromCache<User>("user:42");
user?.nonExistentMethod(); // error: caught at compile time
```

`T` isn't a special type. It's a placeholder that the caller fills in, either directly (`<User>`) or automatically, by TypeScript inferring it from an argument.

## Constrain generics instead of leaving them wide open

A plain `<T>` accepts anything at all, which is often too loose. Say you're writing a helper that reads a property off an object. TypeScript needs to know the object actually has that key:

```typescript
function pluck<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

const price = pluck({ id: 1, price: 29.99 }, "price"); // number
pluck({ id: 1, price: 29.99 }, "weight"); // error: no "weight" on this object
```

`K extends keyof T` is the **constraint**. It says `K` can be any key of `T`, and nothing else. Reach for this pattern whenever you catch yourself writing `Record<string, any>` just to accept "some object with some keys".

## Generic interfaces, classes and defaults

Generics aren't only for functions. A typed event emitter or a repository class both benefit from carrying a type parameter through their whole shape:

```typescript
interface Repository<T, ID = string> {
  findById(id: ID): Promise<T | null>;
  save(entity: T): Promise<void>;
}

class UserRepository implements Repository<User> {
  async findById(id: string) {
    return db.users.find(id);
  }
  async save(user: User) {
    await db.users.upsert(user);
  }
}
```

`ID = string` is a **default**, so most implementations don't need to mention it. It only matters for something like a repository keyed by a number or a composite ID.

## When a generic is the wrong tool

Not every flexible-looking function needs a type parameter. If a function only ever accepts one of three known values, a union is clearer and gives better autocomplete:

```typescript
// Overkill
function setStatus<T extends "idle" | "loading" | "error">(s: T): void {}

// Better — the type itself says exactly what's allowed
function setStatus(s: "idle" | "loading" | "error"): void {}
```

The generic version gains nothing here, because the input type isn't connected to anything else in the signature.

That's the real test for needing a generic: **does the type of one thing (an argument, the return value, a property) depend on the type of another?** If yes, use `<T>`. If you just want to look flexible, a plain union or a simpler signature reads better and catches more mistakes.

## More examples

- `function pluck<T, K extends keyof T>(obj: T, key: K): T[K]`, as above. A type test: `pluck({ a: 1 }, 'a')` should be `number`.
- A generic React component: `function List<T>({ items, render }: { items: T[]; render: (t: T) => ReactNode })`.
- A constraint that requires an ID: `T extends { id: string }`.
- A default for containers: `T = unknown`.
- In most calls, let TypeScript infer `T` from the arguments rather than from the return type.

## Common mistakes

- Making everything generic, with a `T` on every function.
- Constraints so loose they mean nothing, like `T extends any`.
- Inference failing, so callers have to pass four type arguments by hand.
- Variance mistakes in callbacks. A function that takes `(x: T) => void` behaves differently from one that returns `T`.
- Confusing `T[]` and `Array<T>` when `readonly` is involved.
- Hitting recursion limits in complex generic types.
- Using `as T` inside the generic function, which hides bugs.

## When not to use generics

- If there's only ever one type, just write that type.
- For an API client, code generation is better than eight type parameters.
- Don't make a function generic just to avoid a union of two members.
- For plugins, runtime polymorphism with interfaces may be clearer.
- Generics won't validate JSON at runtime.
- If callers always have to fill in the type parameters by hand, the signature is wrong. Simplify it.
