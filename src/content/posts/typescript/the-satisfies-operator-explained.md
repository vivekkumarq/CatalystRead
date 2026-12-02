---
title: "The satisfies Operator: Type Safety Without Losing Inference"
slug: "the-satisfies-operator-explained"
description: "Learn why satisfies beats plain annotations and as const for config-like objects, keeping literal types intact while still checking shape."
publishedAt: "2025-11-02"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Type Safety
  - Type Inference
  - Frontend Engineering
---

For years, TypeScript gave you two bad options when you wanted to check that a value matched a type:

- **Add a type annotation**, and lose the exact, detailed types TypeScript would have worked out.
- **Skip the annotation**, and lose the type check.

The `satisfies` operator, added in TypeScript 4.9, closes that gap. It checks a value against a type *without* changing the type TypeScript infers for it.

## The problem it fixes

Say you're writing a routing config, where each route has a `path` and an optional `auth` flag. You want TypeScript to catch mistakes in the shape. But you also want to keep the exact keys, so you can write `routes.home` with autocomplete instead of looking things up by any string.

```typescript
type RouteConfig = Record<string, { path: string; auth?: boolean }>;

// Annotated: shape is checked, but literal keys are gone
const routesAnnotated: RouteConfig = {
  home: { path: "/" },
  settings: { path: "/settings", auth: true },
};

// routesAnnotated.home  // error: string index signature only
```

Because `routesAnnotated` is annotated as `RouteConfig`, TypeScript forgets the specific keys. It only knows "some string key maps to a route". You lose `home` and `settings` as known keys.

Use `satisfies` instead, and the object keeps its own detailed type while still being checked against `RouteConfig`:

```typescript
const routes = {
  home: { path: "/" },
  settings: { path: "/settings", auth: true },
} satisfies RouteConfig;

routes.home.path;      // "/" — literal key access works
routes.settings.auth;  // boolean, and TypeScript still verified the shape
```

If you misspell a property, or give `path` a number, `satisfies` still reports it, with the same error an annotation would give. The only difference is which type is remembered for the variable afterwards.

## satisfies versus as const

`as const` locks a value down to its most exact literal type, but it doesn't check the structure at all. You can write `{ path: 123 }` and TypeScript won't complain, because `as const` isn't comparing against any target type. It just freezes what's there.

```typescript
const badRoute = { path: 123 } as const; // compiles, but path should be a string
```

You can use both together when you want exact literal types *and* a structure check:

```typescript
const theme = {
  primary: "#1e293b",
  secondary: "#64748b",
} as const satisfies Record<"primary" | "secondary", string>;
```

Here TypeScript confirms the object has exactly the keys `primary` and `secondary` with string values. And `as const` still keeps each value's exact string, instead of widening it to plain `string`.

## Where it's most useful

The sweet spot is an object you want checked, *and* want to keep using with its exact shape afterwards:

- config objects,
- permission maps,
- lookup tables that work like enums,
- default option objects that also need autocomplete on each key.

It isn't a replacement for types on function parameters and return values. Those still benefit from explicit annotations, because callers need a stable contract, not the exact type of whatever you happened to write. Use `satisfies` when a value is defined and used in the same file or module, and its exact shape matters later on. For anything crossing a module boundary, an exported type still does more work than an inferred one.

One caveat: `satisfies` doesn't always check for extra, unexpected properties the way assigning directly to an annotated variable does. Test the exact pattern you're relying on before trusting it completely.

## More examples

- ``const palette = { primary: '#09f', danger: '#f30' } satisfies Record<string, `#${string}`>`` keeps the exact keys (`palette.primary` autocompletes) while checking every value looks like a hex color. Using `as Record<string, string>` instead would forget the keys and lose autocomplete.
- `as const satisfies` works well for a route table.
- A config object that `satisfies PluginOptions` fails the build if a required field is missing, without widening the inferred return types of its callbacks.

## Common mistakes

- Assuming a later change to the value is checked again. It isn't.
- Thinking `satisfies` does anything at runtime. It doesn't.
- Adding an `as` cast that undoes the check.
- Using it instead of a function that validates environment variables when the app starts.
- Forgetting that extra-property checks still depend on how the object is declared.
- Confusing `satisfies never` puzzles in generic helpers.

## When not to use it

- A typed function parameter already checks the argument passed in.
- If you actually want the wider, annotated type, just write the annotation.
- Don't use it to "document" something that's really `any`.
- At trust boundaries, you still need runtime schema validation.
- For a small set of values, an enum or a union may be simpler.
