---
title: "Template Literal Types in Practice"
slug: "template-literal-types-in-practice"
description: "Template literal types can enforce structure in strings like event names, route params, and object paths, and know exactly where to stop using them."
publishedAt: "2025-08-10"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - Template Literal Types
  - TypeScript
  - Type Safety
  - Frontend Engineering
---

Template literal types look like a party trick at first: string interpolation, but for types. Then you hit the problem they solve. Some types are strings, but not *any* string. An event name, a CSS custom property, a route path: these are all strings with a structure. Template literal types let the compiler enforce that structure, instead of trusting a comment.

## Typed event names

A common pattern is building a set of event handler names from a base list:

```typescript
type BaseEvent = "click" | "focus" | "blur";
type HandlerName = `on${Capitalize<BaseEvent>}`;
// "onClick" | "onFocus" | "onBlur"

function on<E extends BaseEvent>(event: E, handler: () => void) {}

on("click", () => {});   // fine
on("clic", () => {});    // error — not in the union
```

This is more useful than it looks in a component library. Instead of writing `onClick`, `onFocus` and `onBlur` as three separate hand-typed props, you build the names from one source list, so they can never drift apart.

## Pulling parts out of a string with infer

Combined with conditional types, template literals can pull named pieces out of a string type, the same way `infer` pulls the type out of a `Promise<T>`:

```typescript
type ExtractRouteParams<T extends string> =
  T extends `${string}:${infer Param}/${infer Rest}`
    ? { [K in Param | keyof ExtractRouteParams<Rest>]: string }
    : T extends `${string}:${infer Param}`
      ? { [K in Param]: string }
      : {};

type Params = ExtractRouteParams<"/users/:userId/posts/:postId">;
// { userId: string; postId: string }
```

This is a real pattern from typed router libraries. You write the route as a plain string, and the type of its parameters is worked out from it. There's no separate parameters type to keep in sync by hand.

## Type-safe object paths

The other place these pay off is dotted paths, the kind of string you pass to a form library or a helper like `get(obj, "user.address.city")`:

```typescript
type PathsOf<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends object
    ? `${Prefix}${K}` | PathsOf<T[K], `${Prefix}${K}.`>
    : `${Prefix}${K}`;
}[keyof T & string];

interface FormValues {
  user: { name: string; address: { city: string } };
}

type FormPath = PathsOf<FormValues>;
// "user" | "user.name" | "user.address" | "user.address.city"

function getValue<P extends FormPath>(path: P): unknown { /* ... */ }
getValue("user.address.city"); // valid
getValue("user.zip");          // error — not a real path
```

Now a typo in a form field name is a compile error, instead of a value that's silently `undefined` in production.

## Knowing when to stop

`PathsOf` above is genuinely useful. Push it one step further, say by adding array indexes or supporting types that refer to themselves, and TypeScript's error messages turn into unreadable walls of nested types. That's your signal to back off.

If a template literal type needs a comment to explain what it does, or if changing unrelated code suddenly makes `tsc` crawl on this file, a runtime check is often the better trade. You get weaker compile-time guarantees, but a type a teammate can actually read, and an error a user can actually understand.

## Quick examples

- ``type EventName = `on${Capitalize<string>}` `` is too wide. It accepts any capitalized word.
- ``type CssVar = `--${string}` `` is a good light check for CSS variable names.
- ``type Route = `/users/${string}/orders/${string}` `` works well for a handful of known patterns.
- An object marked `as const`, plus `keyof`, beats parsing arbitrary strings.
- You can pull a `UserId` out of ``type Key = `user:${string}` `` with `infer`.

A quick test: assigning `'user:12'` to a variable of type ``Key`` passes, and assigning `'12'` fails.

## Common mistakes

- **Combinations exploding.** A template that combines several unions creates every possible combination, which can be enormous.
- **Using them as a parser.** Trying to parse real URLs or HTML with template literal types can hit 10,000 type instantiations and crash the compiler. And it still doesn't validate anything at runtime.
- **Recursive templates that freeze the editor.**
- **Over-constraining translation keys**, so the product team can't add a string without a type change.
- **Letting `any` in**, as in ``user:${any}``, which accepts anything.
- **Expecting runtime checks.** These types disappear when the code is compiled.

## When not to use them

- Use templates for small, closed sets of strings, like event names. Parse URLs at runtime with a library.
- Don't try to type every possible CSS value.
- If the set of values is finite and small, a plain string union is clearer.
- They're the wrong tool for email validation, and they won't replace a schema.
- Generating types from a routes file beats inferring them from one giant template.
- Skip them when your team spends more time fighting the type checker than fixing bugs.

Use template literal types for autocomplete on a limited set of patterns.
