---
title: "Zoneless Angular: Signals as the Notification System Change Detection Always Wanted"
slug: "angular-zoneless-and-signal-based-apps"
description: "What Zone.js was doing on every async hop, how zoneless + signals mark dirty components, and the remaining places you still need to tell Angular that data arrived."
publishedAt: "2026-09-04"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Signals
  - Change Detection
  - Performance
---

**Zone.js** patched timers, promises and DOM events so Angular could run change detection after *anything* async happened. That made demos easy, and production profiles noisy. A third-party widget's `setInterval` could trigger a scan of a large component tree.

**Zoneless mode** removes that patching. Updates happen because you used signals, `OnPush` plus `markForCheck`, or some other explicit notification, not because a zone noticed a microtask.

## What actually marks a view as needing an update

When you write to a signal, it notifies everything that reads it. A template that read `user()` during the last change detection cycle is one of those readers.

So when `user.set` happens, Angular schedules change detection for *that view* (and any children that need it), not the whole app. It's the same idea as fine-grained reactivity libraries, built into Angular's view tree.

```typescript
component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ name() }} — {{ ticks() }}`,
})
export class Badge {
  name = input.required<string>();
  ticks = signal(0);
}
```

If `ticks` updates, this badge refreshes. A sibling that never read `ticks` doesn't. With Zone.js and default change detection, Angular would happily have checked both after any patched event.

## Cases you still have to handle

- **Objects changed in place**, without a signal or a new reference. `OnPush` won't see the change. Replace the object, or use a signal.
- **RxJS that isn't connected through the `async` pipe or `toSignal`.** Subscribe and set a signal in the callback, or the UI will go stale.
- **Canvas and other non-Angular DOM libraries.** They never went through change detection anyway. Keep them isolated.

`provideZonelessChangeDetection()` is not a free "go faster" switch. If your app still changes fields on default-strategy components and relies on zones, Angular will skip change detection and show yesterday's data.

Migrate in this order:

1. Make the component tree `OnPush`.
2. Move state into signals.
3. Turn zoneless on.
4. Watch for tests that expected a `setTimeout` to magically refresh the DOM.

## Tests and fakeAsync

Many test specs were secretly relying on Zone's clocks. Zoneless tests need `whenStable`, or `fixture.detectChanges()`, after writing to signals.

That's more honest, not more annoying. You were always depending on a global patch.

The goal is an app where the profiler shows change detection lining up with real state changes. Signals are the API. Zoneless is the runtime that stops lying about *why* change detection ran.

## An example

A widget polls a price every two seconds with `setInterval`, and writes `this.price = n` on a default-strategy component. With Zone.js, the view refreshes. After `provideZonelessChangeDetection()`, the template stays stale.

The fix is a signal:

```typescript
price = signal<number | null>(null);
ngOnInit() {
  this.id = setInterval(() => {
    this.price.set(readTicker());
  }, 2000);
}
```

- The template reads `price()`.
- A sibling `LastUpdated` component that doesn't read `price` stays idle.
- In a test, call `fixture.detectChanges()` after writing the signal. Don't wrap the test in `fakeAsync` expecting Zone to flush change detection.
- For a WebSocket in RxJS, `toSignal(messages$, { initialValue: null })` is the bridge.
- Setting `this.user.name = x` without a new object or a signal write is still invisible.

## Common mistakes

- **Two clocks.** A chart library updates its canvas from its own timers, so it looks fine, while the Angular bindings next to it are stale until you click somewhere else.
- **Tests that call `tick()` and check the DOM** without `whenStable`, which become flaky.
- **Mixing default and `OnPush` parents**, which can hide a zoneless miss until you change the parent.
- **`markForCheck` called from outside Angular.** It used to work because Zone patched the event. Zoneless needs a notification Angular knows about.
- **An `effect()` that always writes a signal**, creating a loop. `untracked` exists for a reason.
- **Wrapping everything in `NgZone.run`**, which rebuilds Zone in disguise.
- **A third-party SDK's `setTimeout`** that never triggers change detection.

The root mistake is going zoneless without a plan for notifications. Wrap async work that doesn't use signals with an explicit signal set or `markForCheck`, prefer libraries that offer signal-based inputs, and audit your vendors.

## When zoneless is the wrong move

- Don't switch on zoneless in an NgModule-era app where everything uses default change detection and third-party libraries assume Zone. Migrate to `OnPush` and signals first.
- It won't speed up a page whose real cost is a 4 MB bundle or a slow API.
- With only a handful of components, Zone.js noise may be cheaper than the migration.
- Server-side rendering still needs a sound hydration plan. Zoneless doesn't replace incremental hydration.
- Don't run half the app zoneless.

Stay with Zone until signals (or explicit marks) cover all your async boundaries. Then switch, with a checklist of every third-party callback.

## Checklist

- The component tree is `OnPush`, and state flows through signals, before zoneless is turned on.
- RxJS ends up in `toSignal` or the `async` pipe, and in-place mutation is gone.
- Specs use `whenStable` or `detectChanges` after writes, not Zone clocks.
- In the profiler, change detection lines up with signal writes, not with third-party timers.
