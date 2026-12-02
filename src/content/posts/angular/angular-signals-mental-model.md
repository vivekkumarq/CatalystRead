---
title: "A Mental Model for Angular Signals"
slug: "angular-signals-mental-model"
description: "Signals are not just a new API. They change how change detection works. Here is the model that makes signal, computed, and effect click."
publishedAt: "2026-08-18"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Signals
  - TypeScript
  - Frontend Engineering
featured: true
featuredOrder: 2
---

Angular's signals are easy to use and easy to misunderstand. The API is just three functions, `signal`, `computed` and `effect`. The interesting part is the **graph** those functions build, and what that graph means for change detection.

## A signal is a node, not a variable

A signal is a container that knows two things:

1. its current value, and
2. **who has read it**.

Reading a signal inside a reactive context creates a dependency link. Writing to a signal marks everything that depends on it as stale.

```typescript
import { computed, signal } from '@angular/core';

const cart = signal<CartItem[]>([]);

const itemCount = computed(() => cart().length);

const shipping = computed(() => (subtotal() > 50 ? 0 : 4.99));

const subtotal = computed(() =>
  cart().reduce((sum, item) => sum + item.price * item.quantity, 0),
);
```

Calling `cart.set(...)` doesn't "run" anything. It marks `itemCount`, `subtotal` and, through them, `shipping` as *possibly out of date*.

The recalculation happens lazily: only when someone reads them again, and only if their inputs actually changed. A computed that nobody reads costs nothing.

## Computed values are pulled, not pushed

People often miss this laziness. A `computed` isn't a subscription that fires on every write. It's a remembered function that pulls fresh values when asked:

- If nothing reads `shipping()`, it never recalculates.
- If `cart` changes but `subtotal` comes out to the same number, `shipping` sees that its input hasn't changed and skips recalculating. (Signals compare by reference by default. You can change this with the `equal` option.)

The result is **glitch-free** consistency. You can never see `itemCount() === 3` while `subtotal()` still reflects two items.

## Effects are the escape hatch, not the pattern

An `effect` runs whenever its dependencies change, which makes it tempting to use everywhere. Resist that.

Effects are for syncing signals with the **outside world**: localStorage, analytics, the DOM, a chart library.

```typescript
import { Component, effect, inject } from '@angular/core';

@Component({ /* ... */ })
export class ThemePanel {
  private readonly theme = inject(ThemeService);

  constructor() {
    effect(() => {
      document.documentElement.classList.toggle('dark', this.theme.isDark());
    });
  }
}
```

If you're writing an effect that sets another signal, you almost always want a `computed` instead. Deriving state with effects brings back the ordering and timing bugs that signals were designed to remove.

## What this means for change detection

In a **zoneless** app, Angular no longer guesses when to check your components. The signal graph tells it exactly. When a signal read by a template changes, that component, and only that component, is scheduled to refresh.

In practice:

1. **Templates should read signals directly.** Reading it in the template is what registers the dependency.
2. **Prefer signal-based inputs**, `input()` and `model()`, so the graph extends across component boundaries.
3. **Immutable updates matter.** `cart.update(items => [...items, next])` creates a new reference. Changing the array in place doesn't, so nothing refreshes.

## Change how you think, not just your code

Coming from RxJS, the instinct is to translate one to one:

- `BehaviorSubject` becomes `signal`. Good.
- `map` becomes `computed`. Good.
- `subscribe` becomes `effect`. **That one's a smell.**

Most `subscribe` calls in components exist only to copy stream values into fields for the template. With signals, the template reads the source directly, and the copy disappears.

RxJS still owns the asynchronous world: debounced searches, WebSockets, retries and cancellation. Signals own synchronous, derived state. `toSignal` and `toObservable` connect the two cleanly at the boundary.

Keep the graph in your head (values pulling from other values, with effects only at the edges) and every signals decision becomes predictable.

## An example

- `price = signal(10)`, `qty = signal(2)`, and `total = computed(() => price() * qty())`.
- An `effect` logs `total()` in development.
- Updating `qty` recalculates `total`, and the effect runs.
- A template that only reads `price()` doesn't re-run when `qty` changes, because it never read `qty` or `total`.

For a writable value that defaults to a computed result, but that the user can override until the source changes, use `linkedSignal`.

## Common mistakes

- A `computed` with side effects.
- Reading signals inside a `sort` comparator in a computed, without realising those reads count as dependencies.
- Loops: an effect writes a signal that the effect's own computed reads.
- Forgetting `untracked` when you only want to log a value, not depend on it.
- An equality function that always returns `true`, freezing the UI.
- Assuming a signal update reaches the DOM immediately, before change detection runs.

## When signals are the wrong tool

- They don't replace the router.
- They don't replace RxJS time-based operators, like `debounceTime` on raw pointer events.
- Don't put a signal on every mouse movement without sampling.
- They can't share state across browser tabs. Use storage events for that.
- If you need a time-travel log of every event, an event reducer may still be clearer.
- Keeping a `BehaviorSubject` at a WebSocket boundary is fine.
