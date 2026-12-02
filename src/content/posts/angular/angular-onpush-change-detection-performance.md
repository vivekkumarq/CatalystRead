---
title: "OnPush Change Detection: What It Actually Skips"
slug: "angular-onpush-change-detection-performance"
description: "OnPush doesn't make a component faster on its own. It changes when Angular bothers to check it at all. Understanding the difference matters."
publishedAt: "2026-04-07"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Performance
  - Change Detection
  - Frontend Engineering
---

**Change detection** is how Angular works out what to update on screen. By default, it checks every component, every time, after every event it knows about: a click, a timer, an HTTP response.

For most apps that's fine, because each check is cheap. It stops being fine once the component tree grows past a few hundred components, and every keystroke in a search box triggers a full top-to-bottom sweep.

**`OnPush`** is Angular's answer. It narrows down *when* a component is even allowed to be checked.

## The three triggers, and only three

With `ChangeDetectionStrategy.OnPush`, a component is checked when, and only when:

1. one of its inputs receives a **new reference** (a different object, not just changed contents),
2. an event starts inside the component's own template, like a click handler, or
3. it's explicitly marked as needing a check: by `ChangeDetectorRef.markForCheck()`, by an `AsyncPipe` getting a new value, or by a signal it reads in its template changing.

```typescript
@Component({
  selector: 'app-price-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>{{ price() | currency }}</span>`,
})
export class PriceTag {
  price = input.required<number>();
}
```

If `PriceTag`'s parent re-renders but passes exactly the same `price`, Angular skips this component's check entirely. It doesn't just skip updating the DOM. It skips running the check at all.

That's where the speed comes from: fewer components visited in each cycle, not faster checks per component.

## Where it breaks: mutation

The trigger is a **new reference**, not a changed value. Changing an array or object in place, and expecting `OnPush` to notice, is the most common bug this strategy causes:

```typescript
// Breaks OnPush — same reference, different contents
addItem(item: CartItem) {
  this.cart.push(item); // mutation
}

// Works — new reference triggers the check
addItem(item: CartItem) {
  this.cart = [...this.cart, item];
}
```

That's why immutable updates (making a new copy instead of changing the old one) and `OnPush` always come up together. One is meaningless without the other.

Teams that adopt `OnPush` without that discipline usually end up sprinkling `markForCheck()` calls everywhere to compensate, which throws away most of the benefit.

## Signals make this automatic

Signals avoid the mutation trap for state that templates read. Calling `set` or `update` on a signal always sends a change notification, and a template that reads a signal registers that dependency directly:

```typescript
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (item of cart(); track item.id) { <cart-line [item]="item" /> }`,
})
export class CartList {
  cart = signal<CartItem[]>([]);

  addItem(item: CartItem) {
    this.cart.update(items => [...items, item]); // still needs a new array, but the signal API nudges you toward it
  }
}
```

You still need a new array for the signal's value. But signals remove a whole other class of bug: forgetting to call `markForCheck()` after changing state from outside Angular's zone, for example in a WebSocket callback or a third-party library's callback.

## Measure before you commit

Adding `OnPush` isn't free. It changes behaviour. Applying it across an app that relies on mutation will produce visible bugs (stale UI) before it produces any measurable speed-up.

Use the Angular DevTools profiler to find components that appear in lots of change detection cycles but rarely change on screen. Those are the real candidates. A component that rarely re-renders, or is trivially cheap to render, gains nothing from `OnPush` except one more thing to get wrong.

## The sensible default in 2026

For new components built with signal inputs (`input()`) and `signal()` / `computed()` for state, `OnPush` costs almost nothing. The mutation trap mostly doesn't apply, because the signal APIs push you towards immutable updates.

So make it the default for new code. Treat adding it to older, mutation-heavy components as a deliberate refactor, not a quick drive-by optimization.

## A real way this goes wrong

- A list is marked `OnPush`. Then a parent changes an array in place (`items.push`), and the rows stay stale.
- A developer "fixes" it by injecting `ChangeDetectorRef` and calling `markForCheck` from a nested `setInterval`. CPU use goes back to default levels.
- Another child receives a brand-new object on every cycle, from a getter in the template, so `OnPush` never gets to skip it.

The root mistake is turning on `OnPush` as a flag, without immutable inputs and clear events. Pass new array references, avoid template getters that create new objects, and let signals or the async pipe send notifications. Then check in Angular DevTools which components are skipped and which are checked. Don't go by feel.

## When OnPush is the wrong first move

- If the template is hammering the DOM with a 10,000-row table that isn't virtualized, fix that first.
- It won't fix a slow JSON parse that runs on every click.
- Don't sprinkle `markForCheck` around until you've restored the "new reference" contract.
- Default change detection is fine for small admin forms.
- A zoneless app with signals may be a better modern path than a sea of `OnPush` and manual marks.

Use `OnPush` when your inputs are stable references, and you can see the skipped checks in the profiler.
