---
title: "Fetching Async Data with Angular's resource() and httpResource APIs"
slug: "angular-resource-httpresource-apis"
description: "A practical look at how resource() and httpResource replace ad-hoc RxJS pipelines for loading, error, and reload state around async data in Angular."
publishedAt: "2026-05-11"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Signals
  - RxJS
  - Frontend Engineering
---

Every Angular app ends up reinventing the same three values: `loading`, `error` and `data`, wired up by hand around an HTTP call inside a subscription.

It works, but it's boilerplate you write dozens of times, and the cleanup is easy to get wrong. An old subscription overwrites newer data, or a loading flag never switches off after an error.

**`resource()`** and **`httpResource`** fold that whole pattern into one signal-based building block that tracks its own status.

## The resource() building block

`resource()` takes two things:

- a reactive **`params`** function, and
- a **`loader`** that returns a promise.

Whenever the params signal changes, Angular cancels the request in progress and starts a new one automatically. You don't need a manual `switchMap`.

```typescript
import { resource, signal } from '@angular/core';

export class UserProfileComponent {
  userId = signal(1);

  userResource = resource({
    params: () => ({ id: this.userId() }),
    loader: async ({ params, abortSignal }) => {
      const res = await fetch(`/api/users/${params.id}`, { signal: abortSignal });
      if (!res.ok) throw new Error(`Failed to load user ${params.id}`);
      return res.json() as Promise<User>;
    },
  });
}
```

The template reads `userResource.value()`, `userResource.isLoading()` and `userResource.error()` directly, as signals. So the view only re-renders when one of those actually changes.

The `abortSignal` is tied to the request's lifecycle automatically. A user clicking quickly through three profiles will never have an old response race into the UI.

## httpResource for HttpClient users

If your app relies on `HttpClient` for interceptors (auth headers, retries, request logging), `httpResource` gives you the same reactive shape without dropping down to `fetch`:

```typescript
import { httpResource } from '@angular/common/http';

searchQuery = signal('');

results = httpResource<SearchResult[]>(() => ({
  url: '/api/search',
  params: { q: this.searchQuery() },
}));
```

If the reactive function returns `undefined`, the request is skipped entirely. That's a clean way to make search-as-you-type wait until the query is long enough:

```typescript
results = httpResource<SearchResult[]>(() =>
  this.searchQuery().length < 2 ? undefined : { url: '/api/search', params: { q: this.searchQuery() } }
);
```

## Reloading and updating

`resource()` gives you:

- **`.reload()`** to fetch again on purpose, for example after saving a change,
- **`.set()`** and **`.update()`** for optimistic updates, so the UI changes without waiting for the server.

```typescript
async function saveName(name: string) {
  userResource.update(current => current && { ...current, name }); // optimistic
  await api.updateUser(userId(), { name });
  userResource.reload(); // reconcile with server truth
}
```

## Where RxJS still wins

Resources are built for request/response data tied to reactive parameters. They don't replace RxJS operators like `debounceTime` or `merge`, or WebSocket streams.

For a live, ticking price feed, or a debounced autocomplete that needs `switchMap`-style cancellation, keep the Observable, and convert only at the template with `toSignal`.

Use `resource()` when the problem is "fetch this thing whenever these parameters change". Keep RxJS for truly event-driven streams. Mixing the two sensibly is far easier to maintain than forcing everything through one abstraction.

## An example

In older Angular versions, the option was called `request` instead of `params`:

`order = resource({ request: () => this.id(), loader: ({ request }) => fetchOrder(request) })`

- The template uses `order.value()`, `order.isLoading()` and `order.error()`.
- Changing `id` reloads it.
- `httpResource` wraps `HttpClient` with the same shape.
- In-flight loads are aborted when the key changes.

A unit test can stub the loader, and check that setting the same ID twice doesn't fetch twice, if you configured an equality check.

## Common mistakes

- **Using `resource` for POST or DELETE.** It's for reading data. Changes belong in an action.
- **Ignoring errors**, so the UI just shows an empty value.
- **Races.** Without abort, a slow response for ID 1 can overwrite the result for ID 2.
- **Running the loader outside Angular's notifications**, so the view stays stale in a zoneless app.
- **Mixing `async` pipes and `resource`** on one screen, with no single loading story.
- **Reusing `httpResource` with interceptors** that accidentally retry POSTs.
- **Missing inputs in the params.** A page keys its resource only on a route parameter. The user changes a filter signal, but the resource doesn't reload, because the request function captured the initial filter.
- **Reading `.value()` as if it were always data**, ignoring the error state, which throws.
- **Reloads that keep stacking up**, because a computed dependency creates a new object on every change detection cycle.

The root mistake is treating `resource` as magic. Put *every* input the request needs into the params, handle the error and loading states, and keep object identities stable.

## When resource is the wrong tool

- Caches shared across many screens, TanStack Query style, may still want a dedicated library.
- For WebSocket streams, use `toSignal`.
- A tiny widget with one `http.get` that never needs to reload doesn't need it.
- Server-side changes belong in an action, not a resource loader.
- Optimistic lists with rollback need extra code. A mutation library may fit better.
- A fire-and-forget POST with nothing to read back.
- If you need complex orchestration, don't replace a well-tested NgRx effect with resources.
- Uploads with progress need something else.

Use it for request/response data that should stay in sync with signals, and keep changes explicit.
