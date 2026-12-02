---
title: "unknown vs any vs never: Picking the Right Escape Hatch"
slug: "unknown-vs-any-vs-never-in-typescript"
description: "any, unknown, and never look like the same category of weird type but do opposite jobs, here's when each one is actually the right choice."
publishedAt: "2025-10-05"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Type Safety
  - Error Handling
---

`any`, `unknown` and `never` often get lumped together as "the weird TypeScript types". But they aren't variations on one idea. They sit at opposite ends of the type system:

- **`any`** turns type checking off.
- **`unknown`** keeps checking on, but admits you don't know yet what you have.
- **`never`** says a value can't exist at all.

Mixing them up doesn't just read badly. It removes safety you thought you had.

## any: type checking switched off

`any` can be assigned to and from anything, so it quietly defeats every check after it:

```typescript
function parseConfig(json: string) {
  const data: any = JSON.parse(json);
  return data.settings.theme; // no error, even if settings doesn't exist
}
```

The real danger isn't an `any` you write yourself. At least that's visible in code review. It's the *implicit* `any` that appears whenever a function parameter or a `JSON.parse` result has no type and `noImplicitAny` isn't catching it.

Turn that flag on if it isn't already. It's the single most valuable setting for stopping `any` from spreading through a codebase unnoticed.

## unknown: the same job, without the blind trust

`unknown` accepts any value, just like `any`. But you can't *do* anything with it until you narrow it down and prove what it is:

```typescript
function parseConfig(json: string): string {
  const data: unknown = JSON.parse(json);
  return (data as any).settings.theme; // possible, but you had to ask for it explicitly
}

function parseConfigSafely(json: string): string {
  const data: unknown = JSON.parse(json);
  if (
    typeof data === "object" &&
    data !== null &&
    "settings" in data &&
    typeof (data as { settings: unknown }).settings === "object"
  ) {
    return (data as { settings: { theme: string } }).settings.theme;
  }
  throw new Error("invalid config shape");
}
```

That's more code, and it should be. The result of `JSON.parse` really is an unchecked shape, and `unknown` makes you prove what it is before you use it. For anything more than a couple of fields, use a runtime validator instead of hand-written checks.

The other place `unknown` matters is `catch` blocks. In JavaScript you can throw literally anything, not just an `Error`. Since TypeScript 4.4, catch variables can be typed as `unknown`, and they should be, using `useUnknownInCatchVariables`:

```typescript
try {
  riskyOperation();
} catch (err: unknown) {
  if (err instanceof Error) {
    console.error(err.message);
  } else {
    console.error("Unknown error", err);
  }
}
```

## never: the type with no values

`never` doesn't mean "no type given". It means "this can never happen". A function that always throws returns `never`, not `void`:

```typescript
function fail(message: string): never {
  throw new Error(message);
}
```

The more common use of `never` is checking that a `switch` over a union handles every case:

```typescript
type Status = "idle" | "loading" | "error";

function label(status: Status): string {
  switch (status) {
    case "idle": return "Idle";
    case "loading": return "Loading...";
    case "error": return "Error";
    default:
      const exhaustive: never = status;
      return exhaustive;
  }
}
```

If someone later adds `"success"` to `Status` and forgets to handle it here, `status` in the default branch can no longer be assigned to `never`. The build fails at exactly the place that needs updating, instead of silently falling through to a default label at runtime.

## Choosing between them

- **Use `unknown` by default** wherever data enters your program from outside your control: API responses, `JSON.parse`, `catch` blocks and `postMessage` data.
- **Use `never` on purpose**, mostly for exhaustiveness checks and for functions that never return.
- **Treat every `any` as a to-do.** Whether you wrote it or found it, either change it to `unknown` and add a check, or replace it with the real type now that you know what the value is.

## A real way this goes wrong

- The `JSON.parse` result is typed as `any`, and properties are read without any checks. At runtime, the value turns out to be a string.
- A value is cast to `never` just to silence an exhaustiveness error.
- An `unknown` value is immediately cast to a domain type, with no check at all.

The root problem is using escape hatches out of habit. Parse with a validator, use `never` only for real exhaustiveness, and actually narrow your `unknown` values.

## Quick rules

- `any` is the wrong default.
- `unknown` is the wrong place to stop if you never narrow it.
- `never` is the wrong return type for a function that returns.

Use `unknown` at the edges, `never` for the impossible, and keep `any` rare and clearly marked.
