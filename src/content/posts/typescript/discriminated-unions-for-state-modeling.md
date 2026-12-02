---
title: "Discriminated Unions for Modeling State You Can Actually Trust"
slug: "discriminated-unions-for-state-modeling"
description: "Replace scattered boolean flags with discriminated unions to make impossible UI and reducer states unrepresentable, not just unlikely."
publishedAt: "2025-11-30"
updatedAt: "2026-09-16"
category: "TypeScript"
tags:
  - TypeScript
  - Discriminated Unions
  - State Management
  - Frontend Engineering
---

Most state bugs I've debugged in production came from state shapes that allowed combinations that should never exist: `isLoading: true` and `data: [...]` at the same time, or `error` filled in while `isSuccess` is also `true`.

Nobody wrote that state on purpose. The type system simply allowed it, and sooner or later some code path produced it. **Discriminated unions** fix this in the types themselves, instead of relying on a code review checklist.

## The "boolean soup" problem

A typical first attempt at describing a request's state looks like this:

```typescript
interface RequestState<T> {
  isLoading: boolean;
  isError: boolean;
  data: T | null;
  error: string | null;
}
```

Nothing stops `{ isLoading: true, isError: true, data: someData, error: null }`. There are four independent fields describing what should be one state out of a few, and the number of "valid but nonsense" combinations grows quickly as you add fields. Every piece of code that uses this state has to defensively check for combinations that shouldn't exist.

## Model it as a union instead

A discriminated union uses one literal field, called the **tag** or **discriminant**, to say which state you're in. Each state carries only the fields that make sense for it.

```typescript
type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };

function render<T>(state: RequestState<T>) {
  switch (state.status) {
    case "idle":
      return "Waiting to start";
    case "loading":
      return "Loading…";
    case "success":
      return state.data; // data only exists here — no null check needed
    case "error":
      return state.error; // same for error
  }
}
```

Inside the `"success"` branch, `state.data` is guaranteed to exist. TypeScript **narrows** the union based on the `status` check. You never need `state.data!`, or a null check you aren't sure is needed. The type system does the defensive programming for you.

## Exhaustiveness checking catches the case you forgot

The real payoff comes when you add a new state later, say `"canceled"` for aborted requests. In a large codebase, it's easy to forget to handle it somewhere.

Assign the unhandled value to `never` in a `default` branch, and the compiler tells you exactly where you missed it:

```typescript
function label(state: RequestState<unknown>): string {
  switch (state.status) {
    case "idle": return "Idle";
    case "loading": return "Loading";
    case "success": return "Success";
    case "error": return "Error";
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
```

If you add `"canceled"` to the union and forget to handle it here, `state` in the default branch can no longer be assigned to `never`. You get a compile error at exactly the spot that needs updating, instead of an `undefined` slipping through at runtime.

## Reducers work the same way

Redux-style reducers and React's `useReducer` are just discriminated unions on the action side. Give each action a literal `type` field and its own payload shape, and the reducer's `switch` gets the same narrowing and exhaustiveness checks:

```typescript
type CartAction =
  | { type: "add"; itemId: string; quantity: number }
  | { type: "remove"; itemId: string }
  | { type: "clear" };
```

You can't accidentally read `action.itemId` on a `"clear"` action. It won't type-check. That isn't a lint rule people can ignore. It's structurally impossible, which is exactly what you want from state other people will maintain after you.

## A shorter example

```typescript
type Remote<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'err'; error: string }
```

A `switch` on `status` makes `data` available only in the `'ok'` branch. Compare `{ loading: boolean; data?: T; error?: string }`, which allows `loading` and `data` together.

## Common mistakes

- **An optional discriminant.** If the tag can be missing, TypeScript can't narrow on it.
- **Two fields pretending to be a tag**, like a `success` boolean plus an `error` field.
- **A union with no real tag.** Every field stays optional everywhere, so you get none of the benefits.
- **A `default` branch that silently swallows new states**, instead of the `never` check above or `satisfies never`.
- **Nested unions without their own tag.**
- **Different tag names across services**, like `kind` in one and `status` in another, so the tag gets lost in JSON.
- **Using `as` to cast to the happy state.**

The fix: a required tag, a `never` check instead of a catch-all default, and one object shape per state.

## When not to use them

- A single boolean is enough for a checkbox.
- Classes with methods can be better when behaviour differs more than the data does.
- Don't make a union of 40 API error codes if one `AppError` with a `code` field would do, unless you really need the UI to handle each one.
- Use zod's discriminated unions to validate data at the boundary, and the TypeScript union inside your code.
- If your state is really a big grid of flags or dozens of states, a state machine library may be clearer.

Use discriminated unions for a handful of states that can never overlap.
