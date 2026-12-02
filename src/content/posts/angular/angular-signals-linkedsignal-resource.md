---
title: "Angular linkedSignal and resource: Derived State That Can Be Written, Async That Is a Signal"
slug: "angular-signals-linkedsignal-resource"
description: "linkedSignal for writable derived state, resource() for async, and how they compose with computed without recreating NgRx for a form."
publishedAt: "2026-08-31"
category: "Angular"
tags:
  - Angular
  - Signals
  - RxJS
  - State
sources:
  - title: "linkedSignal"
    publisher: "Angular docs"
    url: "https://angular.dev/guide/signals/linked-signal"
  - title: "resource"
    publisher: "Angular docs"
    url: "https://angular.dev/guide/signals/resource"
---

Angular signals started with three functions: `signal`, `computed` and `effect`. Two newer APIs fill real gaps.

- **`linkedSignal`** is for state that's **mostly worked out from a source**, but can be **overridden locally**. Examples: a selected ID that resets when the list changes, or a page number that should clamp when the page size changes.
- **`resource`** (and `rxResource`) handles **async data**. You give it a request function tied to signals, and you get back `value`, `status`, `error` and a way to reload, without stuffing `subscribe` calls into constructors.

## linkedSignal isn't a writable computed

`computed` is read-only. If you tried to keep a `selectedId` in sync with `items()` by having an effect write to another signal, you created a race.

`linkedSignal` takes a computation that produces the next value whenever its source changes, but still gives you `set` and `update` for when the user picks something:

```ts
const items = signal<Item[]>([]);
const selected = linkedSignal({
  source: items,
  computation: (list, prev) => list.find(i => i.id === prev()?.id) ?? list[0],
});
```

Here, when the list changes, the selection stays on the same item if it still exists, and otherwise falls back to the first one.

Good uses:

- selection in the UI,
- form drafts that reset when you switch to a different record,
- feature flags in a session that have a default but can be overridden.

Don't use it as a global store for server data. That's what `resource`, or a proper cache, is for.

## resource: async data as signals

```ts
const id = signal('42');
const user = resource({
  request: () => ({ id: id() }),
  loader: async ({ request }) => fetchUser(request.id),
});
```

The template reads `user.value()` and `user.isLoading()`.

- **Aborting and races** are handled in the loader. Recent versions pass an `AbortSignal` in. Check your version.
- **`rxResource`** wraps Observables, for HTTP code you already have.
- **Waterfalls:** a resource that depends on another resource's value will wait for it, so they run one after another. Don't chain requests unless you really need to.
- **Errors:** show them. A silent `undefined` is how you ship empty screens.

## How they fit with the rest of Angular

Signals work with `OnPush` and with zoneless apps.

`resource` doesn't replace TanStack Query for large, interconnected caches. What it replaces is the `ngOnInit` subscribe boilerplate for data that belongs to one page.

`linkedSignal` and `resource` together cover a surprising number of create/read/update/delete screens.

## Getting started

Read the Angular.dev pages for your exact version, because these APIs changed while they were experimental. In newer versions, `request` is called `params`.

Then delete an effect whose only job was copying a `computed` into a writable signal. That effect was exactly the smell `linkedSignal` was designed to remove.
