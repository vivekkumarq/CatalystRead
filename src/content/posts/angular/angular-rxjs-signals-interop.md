---
title: "RxJS-to-Signals Interop: Using toSignal and toObservable Correctly"
slug: "angular-rxjs-signals-interop"
description: "Practical rules for crossing the boundary between RxJS observables and Angular signals without introducing timing bugs or memory leaks."
publishedAt: "2026-06-22"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - RxJS
  - Signals
  - TypeScript
---

Most Angular codebases now use **signals** for local component state, and **RxJS** for anything that looks like a stream: WebSocket messages, router events, form changes that need debouncing.

The friction shows up where the two meet. `toSignal()` and `toObservable()` exist so you can cross that boundary without managing subscriptions by hand. But both have sharp edges that aren't obvious from the API alone.

## toSignal: reading a stream as a signal

`toSignal()` subscribes to an Observable and exposes its latest value as a signal. It unsubscribes automatically when the surrounding injection context is destroyed.

The catch is the **starting value**. A signal must always have a value, but an Observable might not emit straight away.

```typescript
import { toSignal } from '@angular/core/rxjs-interop';

export class PriceTickerComponent {
  private priceService = inject(PriceService);

  // price$ is cold and only emits after a network round trip
  price = toSignal(this.priceService.price$, { initialValue: null });
}
```

Without `initialValue`, `toSignal` returns `undefined` until the first emission. That forces every consumer to check for it. Set it explicitly, and prefer a marker like `null` over `undefined`, so "no value yet" can be told apart from "field genuinely missing".

If the Observable is guaranteed to emit synchronously, like one backed by a `BehaviorSubject`, use **`requireSync: true`** instead. It's a promise you're making in code, and it fails loudly at runtime if that promise is ever broken, instead of quietly passing `undefined` along.

## toObservable: escaping into RxJS operators

Going the other way, `toObservable()` turns a signal into an Observable, so you can use operators signals don't have, like `debounceTime`, `distinctUntilChanged` and `switchMap`.

```typescript
import { toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, switchMap } from 'rxjs';

searchTerm = signal('');

results = toSignal(
  toObservable(this.searchTerm).pipe(
    debounceTime(300),
    switchMap(term => this.api.search(term)),
  ),
  { initialValue: [] },
);
```

This round trip (signal in, Observable in the middle, signal out) is the standard way to get a debounced search with cancellation, while the component's public API stays a plain signal.

`toObservable` must be called in an injection context: the constructor, a field initializer or `runInInjectionContext`. That's because it uses `effect()` underneath.

## The trap: don't wrap these in effects

A common mistake is adding a manual `effect()` on top of a `toSignal()` result just to react to changes. That's redundant. Reading a signal anywhere reactive already triggers updates.

The other trap is calling `toObservable` inside a loop or a computed. That creates a brand-new Observable, and a new subscription, every time it runs:

```typescript
// wrong — creates a new observable and subscription every time this runs
effect(() => {
  toObservable(this.searchTerm).subscribe(console.log);
});
```

Create interop Observables **once**, as class fields, and let signals do the reacting.

A good rule of thumb:

- the **RxJS side** is for anything involving time (debouncing, cancelling, combining streams),
- the **signal side** is for reading the current state.

Mixing those jobs is what makes interop code hard to understand six months later.

## Examples

- `orders = toSignal(this.api.watchOrders(), { initialValue: [] })`, and the template reads `orders()`.
- A form control's `valueChanges` becomes a signal that feeds a computed price.
- The other way: `toObservable(this.query)` feeds a `switchMap` HTTP call, which you keep in RxJS for its cancellation.
- On the Observable side, use `takeUntilDestroyed`.
- To test it, emit on a `Subject`, then check the signal's value after change detection.

## Common mistakes

- `toSignal` with no `initialValue` (or with `requireSync` on a source that isn't synchronous) throwing on first read.
- Subscribing inside a computed.
- `toObservable` on a signal that updates every animation frame, flooding the operators.
- Calling it outside an injection context without `manualCleanup`. For example, `toSignal(this.http.get(...))` somewhere that doesn't die with the component. The subscription outlives navigation and writes into a destroyed view.
- Using both the `async` pipe and `toSignal` on the same source, which subscribes twice.
- `shareReplay(1)` plus `toSignal` plus another subscriber: now you have three different caching policies.
- Calling `toObservable` from a template getter, which creates a new Observable on every change detection cycle.

The root mistake is interop without thinking about lifetime. Create interop once per injection context, set `requireSync` or `initialValue` on purpose, and let it unsubscribe with the component.

## When you don't need interop

- New features can stay signals-only.
- Don't wrap every signal in `toObservable` just because RxJS feels familiar.
- RxJS is still the right tool for complex cancellation. Don't reimplement `switchMap` by hand with signals.
- If a library only speaks Observables, convert at the boundary, not in every component.
- For a one-off HTTP call, a `resource` loader that `await`s may be simpler than `toSignal`.
- Don't wrap every signal in an Observable just to use one `combineLatest`.
- Don't turn a `BehaviorSubject` into a signal and then keep calling `next` on the subject from five places.

Pick one source of truth.
