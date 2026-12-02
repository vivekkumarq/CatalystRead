---
title: "The TypeScript Strictness Flags Actually Worth Turning On"
slug: "typescript-strictness-flags-worth-enabling"
description: "A practical walkthrough of the compiler flags beyond strict: true that catch real bugs, plus how to adopt them on a large legacy codebase."
publishedAt: "2025-12-28"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Strict Mode
  - Type Safety
  - Developer Tooling
---

These days, `strict: true` is the bare minimum. If a codebase doesn't have it on, that's usually the first thing to fix.

But there's a second group of flags that `strict` doesn't include. Each one catches a particular kind of bug that slips through even a fully strict project. Here's what each does, and the bug it prevents.

## noUncheckedIndexedAccess

This is the most valuable flag most teams haven't turned on.

Without it, reading from an array or a `Record` by index gives you the value type directly, even though the index might not exist:

```typescript
const users: Record<string, { name: string }> = {};
const user = users["missing-id"]; // typed as { name: string }, not undefined
console.log(user.name); // runtime crash, no compile error
```

With `noUncheckedIndexedAccess` on, `users["missing-id"]` is typed as `{ name: string } | undefined`. You have to handle the missing case before reading `.name`. This flag alone catches a huge number of "cannot read property of undefined" bugs before they ship.

## exactOptionalPropertyTypes

By default, an optional property `foo?: string` really means `string | undefined`. TypeScript treats setting it to `undefined` the same as leaving it out.

That difference matters when the *presence* of a key changes behaviour. Think of a `PATCH` request, where leaving a field out means "don't change it" but sending `undefined` means "clear it".

```typescript
interface UpdateUser {
  nickname?: string;
}

const patch: UpdateUser = { nickname: undefined }; // allowed without the flag
```

With `exactOptionalPropertyTypes`, that line is an error, unless the type explicitly says `nickname?: string | undefined`. It makes you decide on purpose between "missing" and "deliberately empty", which matters in API payloads far more than most teams expect.

## noImplicitOverride

In a class hierarchy, nothing tells you by default whether a subclass method is *meant* to override a parent method, or just happens to have the same name.

Rename the parent's method, and the subclass's version silently stops overriding anything. It's now just an unrelated method with the old name.

```typescript
class Base {
  serialize(): string { return "{}"; }
}

class Derived extends Base {
  override serialize(): string { return "{...}"; } // must say `override`
}
```

With `noImplicitOverride`, two things become errors:

- forgetting `override` on a method that does override a parent method, and
- writing `override` on a method that doesn't override anything.

The second one is what catches "the rename broke my subclass".

## noPropertyAccessFromIndexSignature

This one is more about making intent clear than about safety. It makes you use brackets (`obj["dynamicKey"]`) for properties that only exist through an index signature, and saves dot notation for properties that are explicitly declared.

It's a smaller win, but you can see at a glance which property reads are "known and guaranteed" and which are "dynamic and might be missing".

## Turning them on gradually

On a large existing codebase, don't switch all of these on at once. `noUncheckedIndexedAccess` alone can produce thousands of errors in code that indexed into arrays and objects casually.

A practical approach:

1. **Enable one flag at a time.** Start with `noUncheckedIndexedAccess`, because it finds the most real bugs for the least noise.
2. **For truly hard spots**, use `// @ts-expect-error` with a comment linking to a follow-up task, instead of turning the whole flag off.
3. **If your build supports `tsconfig.json` files per folder**, turn new flags on in newer folders first and expand outwards. New code shouldn't inherit old sloppiness while you migrate the rest.

Treat the errors from a newly enabled flag as a backlog, not a blocker. Most of them are real bugs that were invisible before, not false alarms.

## A real way this goes wrong

- `strict` is on, except `strictNullChecks`, because of a big migration. So `undefined` still crashes production.
- `noImplicitAny` is off, and `any` floods the codebase.
- `skipLibCheck` hides a broken dependency that then fails in the browser.

The root problem is a set of flags that gives a false sense of safety. Turn on the flags that match the bugs you actually have, module by module, and track every remaining `any` as measured debt.

## When not to bother

- Maximum strictness on a throwaway script is just ceremony.
- Don't turn on `exactOptionalPropertyTypes` the night before a launch without a plan.
- Flags don't replace tests.

Tighten the settings when you're ready to work through the errors.
