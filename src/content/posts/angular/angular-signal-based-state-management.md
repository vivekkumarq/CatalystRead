---
title: "State Management Patterns in Modern Signal-Based Angular"
slug: "angular-signal-based-state-management"
description: "How signals change the calculus around state management in Angular, and when a plain service with writable signals is enough versus reaching for a store."
publishedAt: "2026-08-20"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Signals
  - State Management
  - Architecture
---

Before signals, most Angular apps ended up with NgRx, or a service full of `BehaviorSubject`s, just to make change detection behave predictably.

Signals removed much of that need, because fine-grained reactivity is now built into the framework. But that means teams are re-arguing a question that used to have one obvious answer: do you still need a store, and if so, what does it actually give you now?

## The baseline: a service with writable signals

For most feature-level state, a plain injectable service holding writable signals is enough. It's far simpler than the machinery it replaces:

```typescript
@Injectable({ providedIn: 'root' })
export class CartStore {
  private items = signal<CartItem[]>([]);

  readonly cartItems = this.items.asReadonly();
  readonly total = computed(() =>
    this.items().reduce((sum, item) => sum + item.price * item.quantity, 0)
  );
  readonly itemCount = computed(() => this.items().length);

  add(item: CartItem) {
    this.items.update(current => [...current, item]);
  }

  remove(id: string) {
    this.items.update(current => current.filter(i => i.id !== id));
  }
}
```

The key detail is **`asReadonly()`**. Any component can inject `CartStore` and read `cartItems()` reactively, but all writes have to go through `add` and `remove`. That's where you'd add validation or logging.

This gives you about 90% of what a store framework does:

- one source of truth,
- derived values with `computed`,
- no manual subscription cleanup, because signals clean themselves up when whatever reads them is destroyed.

## When a plain service starts to struggle

The pattern starts to strain when you need things a service alone can't provide cleanly:

- time-travel debugging across the whole app,
- a log of actions that can be saved, for support tools,
- updates across many independent slices that must all happen together.

That's when **`@ngrx/signals`** earns its place. It keeps the signal-based API, but adds structure for larger state trees:

```typescript
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState({ items: [] as CartItem[] }),
  withComputed(({ items }) => ({
    total: computed(() => items().reduce((sum, i) => sum + i.price * i.quantity, 0)),
  })),
  withMethods((store) => ({
    add(item: CartItem) {
      patchState(store, { items: [...store.items(), item] });
    },
  })),
);
```

It does nearly the same as the hand-written version. But `signalStore` gives every store in a codebase the same shape. Every store looks familiar to a new team member, and that matters more as the *number* of stores grows than as any one store grows.

## Don't put everything in a store

The most common mistake in the signal era is treating every piece of state as global by default.

Local UI state (whether a dropdown is open, which tab is active, a form in progress) belongs in `signal()` calls inside the component itself, not hoisted into a shared store.

Moving state into shared scope should be a deliberate decision, made when a second, unrelated component genuinely needs to read it. Signals made state management cheap. So now the discipline has to come from where you draw the boundaries, because the tools won't enforce it for you.

## An example

- A `CartStore` service holds `items = signal<Line[]>([])`, `total = computed(() => ...)`, and `add` and `remove` methods that update with immutable copies.
- Components inject the store and read its signals in templates.
- For server data, the store uses `resource` or a repository. Components don't make HTTP calls themselves.
- A test creates `CartStore` with a fake repository, and checks `total()` after calling `add`.

## Common mistakes

- **Changing nested values in place**, like `items()[0].qty++`, which skips notifications.
- **Giant stores** that turn into "god objects".
- **Duplicating server data** in the store *and* in a query library.
- **Putting every local input in a global store.**
- **Effects that save to `localStorage` on every keystroke**, without debouncing.
- **Accidentally having two instances** of a store that should be `providedIn: 'root'`, so you get two separate carts.
- **A "store" that's just a file of exported signals**, changed from anywhere. Two features both increment the cart count. A computed tax never updates because it captured a value once instead of reading the signal. An effect writes back into the same signal and loops until the page stutters.

The root mistake is global, changeable signals with no API around them. Put all writes inside functions, keep effects for interop and logging, and group related state so updates happen together.

## When a signal store is the wrong tool

- NgRx is still reasonable for event-sourced, audit-heavy apps that already have many reducers.
- A widget with two signals doesn't need a store.
- Don't save a 5 MB editor document from a computed signal.
- If the team isn't using zoneless or `OnPush`, a store alone won't fix change detection.
- URL state belongs in the router, not a parallel store.
- Server data with stale-while-revalidate caching belongs in a query library.
- Undo and redo for complex graphs needs events modelled properly.
- For a tooltip, a local component signal beats a global store.

Use shared signal state when several features really share one live model, and you can name every way it changes.
