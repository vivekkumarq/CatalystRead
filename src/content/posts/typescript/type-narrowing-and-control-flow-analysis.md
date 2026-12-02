---
title: "Type Narrowing and Control Flow Analysis, Beyond typeof"
slug: "type-narrowing-and-control-flow-analysis"
description: "A tour of how TypeScript actually narrows types through your control flow, from typeof guards to custom predicates, and where narrowing quietly breaks."
publishedAt: "2025-09-07"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - Type Narrowing
  - TypeScript
  - Control Flow
  - Type Safety
---

TypeScript's **control flow analysis** does more work than most people realize. It doesn't just match `typeof x === "string"` against a type. It follows assignments, early returns and branches through your actual code, to work out exactly what a variable could be at every point in a function.

Making a type more specific like this is called **narrowing**. Knowing how far it reaches, and where it stops, saves you from unnecessary type assertions, and from narrowing bugs that only show up at runtime.

## The guards you already use

`typeof` and `instanceof` are the two most common narrowing checks, and TypeScript understands both:

```typescript
function formatId(id: string | number) {
  if (typeof id === "string") {
    return id.padStart(8, "0"); // id is string here
  }
  return id.toFixed(0); // id is number here
}
```

`instanceof` does the same for classes:

```typescript
function handle(error: Error | HttpError) {
  if (error instanceof HttpError) {
    console.log(error.statusCode); // narrowed to HttpError
  }
}
```

## Discriminated unions narrow the whole object

When a type is a union of object shapes that share a literal "tag" field, checking that one field narrows the whole object:

```typescript
type Result =
  | { status: "success"; data: string[] }
  | { status: "error"; message: string };

function render(result: Result) {
  if (result.status === "error") {
    return result.message; // data isn't even a valid property here
  }
  return result.data.join(", ");
}
```

It's worth designing your types around this on purpose. It's why discriminated unions beat a flat object full of optional fields for anything that describes state.

## Writing your own guards

When the built-in checks don't cover what you need, a **type predicate** function teaches the compiler your own rule. The return type `user is Admin` tells TypeScript what a `true` result means:

```typescript
interface Admin { role: "admin"; permissions: string[] }
interface Member { role: "member" }

function isAdmin(user: Admin | Member): user is Admin {
  return user.role === "admin";
}

function grant(user: Admin | Member) {
  if (isAdmin(user)) {
    user.permissions.push("read"); // narrowed via the predicate
  }
}
```

**Assertion functions** do the same for the "throw if it's not this type" pattern, which is common in validation code. After the call, TypeScript treats the value as narrowed, with no `if` needed:

```typescript
function assertIsAdmin(user: Admin | Member): asserts user is Admin {
  if (user.role !== "admin") throw new Error("not an admin");
}

function grantAdmin(user: Admin | Member) {
  assertIsAdmin(user);
  user.permissions.push("read"); // narrowed after the assertion, no if needed
}
```

The `in` operator is a lighter option when you just need to check that a property exists:

```typescript
function speak(pet: { bark(): void } | { meow(): void }) {
  if ("bark" in pet) {
    pet.bark();
  } else {
    pet.meow();
  }
}
```

## Where narrowing quietly disappears

Narrowing follows the flow of your code, so it doesn't carry into a closure. TypeScript can't prove that a captured variable wasn't changed by the time an async callback runs:

```typescript
function process(value: string | null) {
  if (value === null) return;
  setTimeout(() => {
    value.trim(); // error — narrowing didn't carry into the callback
  }, 0);
}
```

The usual fix is to copy the narrowed value into a new `const` before the closure captures it. A `const` can't be reassigned, and TypeScript trusts that.

The other common surprise is `.filter(Boolean)`. It looks like it should turn `(T | null | undefined)[]` into `T[]`, but it doesn't, because `Boolean` isn't typed as a type predicate:

```typescript
const values: (string | null)[] = ["a", null, "b"];
const filtered = values.filter(Boolean); // still (string | null)[]

const narrowed = values.filter((v): v is string => v !== null); // string[]
```

It's a small difference, but it's exactly the kind of thing that quietly brings back a null check three functions further down.

## Quick reference

- `if (typeof x === 'string')` narrows to `string`.
- `if (x != null)` removes both `null` and `undefined`.
- A custom guard like `isCat(x: Animal): x is Cat` can check a tag field.
- After a `throw` or `return`, the rest of the function is narrowed.
- `switch (event.type)` with an `assertNever` call in the `default` branch catches unhandled cases.
- For objects, prefer `'foo' in value` over `value && value.foo`, so TypeScript and the runtime agree.

## Common mistakes

- **Narrowing lost after `await`.** If TypeScript can't prove the variable is unchanged (for example, because of aliases), the narrowing is dropped.
- **Using `in` on primitives.** It only works on objects.
- **Type guards that lie.** If your `isAdmin` returns `true` for the wrong value, TypeScript believes it anyway.
- **`!` non-null assertions** that skip the check instead of doing it.
- **A tag field that isn't a literal type**, so TypeScript can't narrow on it.
- **Changing a union object** so its tag and its data no longer match.
- **Closures that capture a narrowed variable** which is later reassigned.

## When narrowing isn't the answer

- Parsing with zod at the boundary beats a pile of `typeof` checks deep in your code. Don't write 12 guards for one JSON blob. Parse it once.
- Narrowing can't fix `any`.
- In plain JavaScript without TypeScript, a map of handlers gives you exhaustive handling at runtime.
- `as` is not narrowing. It just tells the compiler to trust you.
- For DOM elements, `instanceof HTMLElement` is the right check, not comparing `tagName` strings that you'll forget to maintain.
