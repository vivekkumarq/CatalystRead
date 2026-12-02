---
title: "Angular's Built-in Control Flow: @if, @for, and @switch"
slug: "angular-control-flow-if-for-switch"
description: "The new block syntax replaces *ngIf and *ngFor with something faster to compile, easier to read, and harder to misuse."
publishedAt: "2026-01-12"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - TypeScript
  - Frontend Engineering
  - Performance
---

For years, showing things conditionally in an Angular template meant `*ngIf`, `*ngFor`, and some `ng-template` gymnastics whenever you needed an `else` branch.

The built-in **control flow blocks**, `@if`, `@for` and `@switch`, replace all of that. They read like the programming language you already know, compile more efficiently, and you no longer have to import `CommonModule` into every standalone component.

## @if without the ng-template dance

The old `*ngIf` / `else` pattern needed a named template reference just to show a fallback. `@if` makes `else` (and `else if`) a normal keyword:

```typescript
@Component({
  selector: 'app-order-status',
  template: `
    @if (order().status === 'shipped') {
      <p>Your order shipped on {{ order().shippedAt | date }}.</p>
    } @else if (order().status === 'cancelled') {
      <p class="error">This order was cancelled.</p>
    } @else {
      <p>Processing — hang tight.</p>
    }
  `,
})
export class OrderStatus {
  order = input.required<Order>();
}
```

Angular also **narrows the type** inside each branch. If `order().status` were a discriminated union, TypeScript would know exactly which shape you have inside each block. `*ngIf` templates could never do that reliably.

## @for, and why track is required

`@for` requires a `track` expression. That requirement is the biggest correctness improvement in this whole feature.

`*ngFor` let you leave out `trackBy`. When you did, Angular quietly destroyed and rebuilt every DOM element whenever the array changed, losing input focus, animation state and scroll position along the way.

```typescript
@Component({
  template: `
    @for (item of cart(); track item.id) {
      <cart-line [item]="item" />
    } @empty {
      <p>Your cart is empty.</p>
    }
  `,
})
export class CartList {
  cart = input.required<CartItem[]>();
}
```

Because `track` is part of the syntax, not an optional input, a big list can never quietly fall back to rebuilding everything.

Inside the block, you also get built-in variables: `$index`, `$count`, `$first`, `$last`, `$even` and `$odd`. No more `let i = index` boilerplate.

The **`@empty`** block is another quiet win. A "no results" message used to need a separate `*ngIf="items.length === 0"`, repeating the length check `*ngFor` was already doing. Now it's one block, with one source of truth.

## @switch for several states

`@switch` replaces `[ngSwitch]` and `*ngSwitchCase` with the same block syntax. It's a better fit whenever you have more than two or three states that can't overlap:

```typescript
@Component({
  template: `
    @switch (connection().state) {
      @case ('connected') { <status-dot color="green" /> }
      @case ('connecting') { <status-dot color="amber" pulsing /> }
      @case ('error') { <status-dot color="red" /> }
      @default { <status-dot color="gray" /> }
    }
  `,
})
export class ConnectionIndicator {
  connection = input.required<Connection>();
}
```

Unlike a JavaScript `switch`, there's no fall-through to worry about. Each `@case` is its own separate block.

## The performance gains are real

These blocks aren't directives created at runtime. The Angular compiler turns them directly into instructions ahead of time. That means:

- smaller generated code,
- no directive metadata to look up while rendering,
- and, importantly for `@for`, a diffing algorithm that uses your `track` key, instead of comparing by array position.

## Migrating existing templates

Angular ships a schematic that does most of the conversion for you:

```bash
ng generate @angular/core:control-flow
```

Run it, then read the diff carefully. The one thing to check by hand is any `*ngFor` that relied on position-based tracking. Pick a real `track` key, usually an ID. Defaulting to `$index` brings back exactly the bug the new syntax was designed to prevent.

## An example

- A list uses `@for (item of items(); track item.id)`, with `@empty { <p>None</p> }`.
- A nested `@if (item.alert())` shows a banner.
- `@switch (status())` maps `'ok' | 'warn' | 'err'`, with an `@default` that logs a warning in development, so a new state never gets silently swallowed.
- Tracking by ID means reordering the list doesn't destroy the inputs in each row.

Migrate one template at a time. `*ngFor` and `@for` can live side by side during the change.

## Common mistakes

- `track $index`, which brings back the identity bug.
- Expecting `@if (user = auth())` to assign a variable. That isn't supported syntax.
- Forgetting `@empty`, and showing a blank card.
- `@switch` comparing objects, which compares by reference, not by value.
- Using `@for` on an array that's recreated on every emission of an observable, without a proper `track`.
- Mixing old structural directive syntax and new control flow in the same template, which confuses readers.

## What control flow won't do

- It isn't state management.
- Don't replace a set of heavy tabs with a 2,000-line nested `@switch`.
- Existing `NgIf` templates that are already clear can wait.
- It won't virtualize a 10,000-row table.
- If you generate templates with a tool, update the generator before half-migrating by hand.
