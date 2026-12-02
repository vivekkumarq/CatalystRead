---
title: "Data Fetching and Caching Patterns with TanStack Query"
slug: "react-tanstack-query-data-fetching-patterns"
description: "Practical TanStack Query patterns for query keys, cache invalidation, and optimistic updates that hold up in real React applications."
publishedAt: "2026-05-05"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - TanStack Query
  - Data Fetching
  - Caching
---

Fetching data with `useEffect` plus `useState` works fine, until you need any of these:

- caching,
- de-duplicating requests that happen at the same time,
- refetching in the background when the window regains focus,
- retrying with backoff.

At that point you're rebuilding TanStack Query badly, one `useEffect` at a time.

The library's API is small. The real complexity is in getting **query keys** and **invalidation** right.

## Query keys are your cache's structure

Every query is identified by its **key**. How you structure keys decides what you can invalidate later.

Flat keys like `['user', userId]` work for simple cases, but fall apart once you need to invalidate a whole category. A key "factory" gives you a hierarchy:

```javascript
// structured keys let you invalidate at different levels of granularity
const userKeys = {
  all: ['users'],
  lists: () => [...userKeys.all, 'list'],
  list: (filters) => [...userKeys.lists(), filters],
  detail: (id) => [...userKeys.all, 'detail', id],
};

useQuery({
  queryKey: userKeys.detail(userId),
  queryFn: () => fetchUser(userId),
});
```

```javascript
// invalidate every user-related query after a mutation that could affect any of them
queryClient.invalidateQueries({ queryKey: userKeys.all });

// invalidate only the list views, leaving cached detail pages alone
queryClient.invalidateQueries({ queryKey: userKeys.lists() });
```

This hierarchy is what makes invalidation precise, instead of a blunt "refetch everything" after every change.

## Optimistic updates that stay consistent

For changes where waiting is noticeable, like reordering a list or flipping a toggle, update the cache immediately and roll back if the request fails. The UI stays fast without showing the wrong state for long:

```javascript
const mutation = useMutation({
  mutationFn: updateTodo,
  onMutate: async (newTodo) => {
    await queryClient.cancelQueries({ queryKey: ['todos'] });
    const previous = queryClient.getQueryData(['todos']);

    queryClient.setQueryData(['todos'], (old) =>
      old.map(t => (t.id === newTodo.id ? newTodo : t))
    );

    return { previous }; // context for rollback
  },
  onError: (err, newTodo, context) => {
    queryClient.setQueryData(['todos'], context.previous);
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey: ['todos'] });
  },
});
```

1. **`onMutate`** cancels any refetch in progress, saves the old data, and applies the optimistic change.
2. **`onError`** puts the saved data back.
3. **`onSettled`** refetches, so the cache ends up matching the server.

The `cancelQueries` call matters more than it looks. Without it, a background refetch that's already running can finish *after* your optimistic update, and silently overwrite it with old data.

## staleTime: the setting most people ignore

By default, `staleTime` is `0`. Every query counts as stale immediately, so it refetches on every mount and every time the window regains focus.

That's right for truly live data. But for a list of countries, or the user's own profile, it causes pointless network traffic:

```javascript
useQuery({
  queryKey: ['countries'],
  queryFn: fetchCountries,
  staleTime: 1000 * 60 * 60, // an hour — this data changes rarely
});
```

Setting `staleTime` per query, based on how often the data really changes, is one of the biggest performance wins available. It directly cuts redundant requests.

## Queries that depend on other queries

When one query needs another query's result, use `enabled` to hold it back, instead of nesting fetches by hand:

```javascript
const { data: user } = useQuery({ queryKey: ['user', id], queryFn: () => fetchUser(id) });

const { data: projects } = useQuery({
  queryKey: ['projects', user?.teamId],
  queryFn: () => fetchProjects(user.teamId),
  enabled: !!user?.teamId,
});
```

The second query stays out of the cache, and out of the loading state, until its dependency is ready. You don't fire off a request you already know will fail.

## A typical setup

- `useQuery({ queryKey: ['order', id], queryFn })` with `staleTime: 30_000`.
- A `useMutation` that invalidates `['order', id]` after saving.
- `useQueries` to run a dashboard's queries in parallel.
- `retry` configured so POST requests aren't retried.
- Prefetching on hover with `queryClient.prefetchQuery`, for the order the user is likely to open next.
- In tests, a `QueryClient` with `retry: false`, plus MSW to mock the network.
- The Query Devtools, to inspect cache keys.

## Common mistakes

- **Keys that leave something out.** Leave out the tenant ID and one customer can see another's cached data. Leave out a filter and users see the wrong cached page. Keys must include *every* input to the query.
- **`staleTime: Infinity` with no invalidation**, for example on an account balance.
- **Mutations that forget to invalidate.**
- **Fetching the same data in Query *and* in an effect.**
- **Using Query for local form state.**
- **A global `gcTime: 0`**, which throws the cache away constantly.
- **Mutations that write the wrong shape** into the cache.
- **Forgetting `enabled: !!id`**, so the app fires a request to `/orders/undefined`.
- **Queries created in a loop**, making N separate caches.

## When TanStack Query is the wrong tool

- With Server Components, a simple fetch may be enough.
- For WebSockets, use a store plus invalidation instead.
- Don't put a 50 MB dataset in the cache.
- Local UI state belongs in `useState`, not Query.
- If the app has just one GET request, a `useEffect` is fine.
- GraphQL clients with their own cache can fight Query. Pick one cache.
- Don't use it as a general event bus.

It shines for server data, with a caching policy you can explain.
