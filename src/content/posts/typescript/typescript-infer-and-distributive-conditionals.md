---
title: "infer and Distributive Conditional Types, Without the Folklore"
slug: "typescript-infer-and-distributive-conditionals"
description: "How to pull types out of functions and promises with infer, why unions distribute, and the [T] trick when you do not want that."
publishedAt: "2026-08-17"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Type System
  - Generics
---

`infer` is how a conditional type reaches inside another type and gives a name to one piece of it. Together with **distributive conditional types**, it's how `ReturnType`, `Awaited` and half the utility types in TypeScript's standard library work.

It looks like magic until you know two rules:

1. Inference happens in the `extends` part of the conditional.
2. A bare type parameter like `T` is applied to each member of a union separately. This is called **distribution**.

## Pulling out an inner type

```typescript
type Awaited<T> = T extends Promise<infer U> ? Awaited<U> : T;

type Elem<T> = T extends (infer U)[] ? U : never;

type FirstArg<T> = T extends (a: infer A, ...rest: never[]) => unknown ? A : never;
```

- The name after `infer` can only be used in the "true" branch.
- If the pattern doesn't match, TypeScript takes the "false" branch.
- You can nest `infer`. Recursive types need a branch that eventually stops, the way `Awaited` stops when it reaches something that isn't a promise.

A practical use: getting the payload type out of a React prop getter or a tRPC procedure, without copying the inner type by hand. When the library changes its wrapper, your `infer` follows along.

## Distribution: the surprise

When you write `T extends Foo ? X : Y` and `T` is a union, TypeScript applies the conditional to each member separately and joins the results. That's why `Exclude<"a" | "b" | "c", "a">` works.

```typescript
type Distribute<T> = T extends string ? T : never;
// Distribute<"a" | 1> is "a"
```

Sometimes you **don't** want that. You want to test the union as a whole. Wrap the parameter in square brackets:

```typescript
type IsUnionWhole<T> = [T] extends [string] ? true : false;
// ["a" | 1] extends [string] is false
```

Wrapping in a tuple is the whole trick. You'll see it in `NoInfer` workarounds, and in helpers that detect `any` or `never`.

## Debugging a type that "should work"

Try it with a concrete type in the playground, for example `type Debug = YourThing<SomeUnion>`, and look at the result.

- **A union member disappeared?** It was distributed.
- **The `infer` result became `unknown`?** The `extends` pattern didn't match. Common causes are optional parameters, overloads and `this` types.
- **Overloaded functions:** inference uses the last overload unless you write something more precise.

In a public `.d.ts`, prefer a named helper type over a 12-line nested conditional. The compiler will cope either way, but your teammates need to be able to read the exports. `infer` is a scalpel. A utility type that fills the whole screen is a sign the runtime API should have been simpler.

## An example

Say you want the payload type from a function shaped like `() => Promise<{ data: User }>`:

```typescript
type Payload<T> = T extends (...args: never[]) => Promise<infer R>
  ? R extends { data: infer D }
    ? D
    : never
  : never;
```

For `T = typeof fetchUser`, `Payload<T>` is `User`. If `fetchUser` is overloaded, you may get the last overload. In that case, just export a `User` type from the module instead of digging it out.

- To remove `null` from a union, use `Exclude<T, null>`.
- To test whether the whole thing is a promise, wrap it: `[T] extends [Promise<unknown>]`.

## Common mistakes

- **`T extends any ? ...`** distributes, and can turn `any` into a mess.
- **`infer` inside generic function types** fails in surprising ways.
- **Recursive types with no stopping point** hit the instantiation depth limit.
- **Distributing over `never` gives `never`**, which can swallow error messages in generic constraints.
- **Wrapping everything in `[T] extends [T]` out of habit**, and then wondering why `Exclude` stopped working.
- **Accidental distribution** producing APIs typed as `Foo | Bar` that are wider than intended.
- **A type-level program nobody can debug.** Keep types shallow.

## When not to use it

- If the runtime value is right there, `typeof` and a named interface beat a 15-line `infer` chain.
- For API clients, generating types from OpenAPI beats inferring them from fetch wrappers by hand.
- Don't use `infer` to "parse" arbitrary URL strings with template types. You'll freeze the type checker.
- If a library exports the inner type, just import it.
- Don't infer what you could simply pass in as a generic parameter.

Use `infer` sparingly, at library boundaries where the wrapper is the only source of truth.

## Checklist

- A bare `T extends` means you want distribution. Otherwise, wrap it as `[T]`.
- `infer` names are only used in the true branch, and the false branch is `never` or a documented default.
- Public helper types have names. Long nested conditionals stay private.
- Debug with a concrete `type Debug = ...` before blaming the compiler.
