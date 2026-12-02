---
title: "Route Preloading Strategies and Code Splitting in Angular"
slug: "angular-route-preloading-code-splitting"
description: "How Angular's router preloading strategies work under the hood, and how to combine them with lazy-loaded routes for faster perceived navigation."
publishedAt: "2026-06-08"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Router
  - Performance
  - Code Splitting
---

Lazy loading routes is the easy win. Split each feature into its own chunk, load it when the user navigates there, and your first download shrinks dramatically.

The harder problem is the gap it creates. Now when the user clicks a link, they wait for a network request that didn't need to happen at that exact moment.

**Preloading strategies** close that gap. They fetch chunks *before* navigation, during idle time the browser would otherwise waste.

## Lazy loading as the starting point

With standalone routing, it's one line per route, using a dynamic `import()`:

```typescript
export const routes: Routes = [
  {
    path: 'reports',
    loadComponent: () => import('./reports/reports.component').then(m => m.ReportsComponent),
  },
  {
    path: 'settings',
    loadChildren: () => import('./settings/settings.routes').then(m => m.SETTINGS_ROUTES),
  },
];
```

Each `loadComponent` or `loadChildren` target becomes its own chunk at build time. That's needed, but it isn't enough. Without a preloading strategy, each chunk only starts downloading the moment the user navigates to it.

## PreloadAllModules, and where it falls short

The built-in `PreloadAllModules` strategy downloads every lazy route in the background, right after the app starts:

```typescript
provideRouter(routes, withPreloading(PreloadAllModules));
```

That's fine for small and medium apps, where the lazy code adds up to a modest amount.

It falls apart in large apps with dozens of features. You end up downloading code for routes this user will never visit. Picture an admin panel being preloaded for a user who's never even seen the admin link, competing for bandwidth with the chunk they actually need next.

## A custom strategy based on route data

A custom `PreloadingStrategy` lets you opt routes in one by one, through route data. This is the pattern that scales:

```typescript
@Injectable({ providedIn: 'root' })
export class SelectivePreloadStrategy implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    return route.data?.['preload'] ? load() : of(null);
  }
}
```

```typescript
{
  path: 'reports',
  loadComponent: () => import('./reports/reports.component').then(m => m.ReportsComponent),
  data: { preload: true },
}
```

Now the product team is in control. Mark the two or three routes users visit most with `preload: true`, and leave rare paths (settings, an admin section, a rarely used export) to load on demand.

## Going further: network-aware, idle-time preloading

You can make the strategy smarter:

- Use the **Network Information API** to skip preloading when the user has turned on data saving, or is on a slow connection.
- Use **`requestIdleCallback`**, so preloading never competes with the main thread while the user is interacting.

```typescript
preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
  const connection = (navigator as any).connection;
  if (connection?.saveData || !route.data?.['preload']) return of(null);

  return new Observable(subscriber => {
    const id = requestIdleCallback(() => load().subscribe(subscriber));
    return () => cancelIdleCallback(id);
  });
}
```

## Pairing with @defer for finer control

Route-level splitting handles the boundaries between pages. But one route can still contain a heavy component that isn't needed on first paint, like a chart library behind a tab.

`@defer` blocks split code further *within* a route, so the two tools don't compete. Router preloading gets the next screen's shell ready, and `@defer` holds back what's inside it until it's actually visible or used.

## An example

- `/admin` and `/shop` both use `loadChildren`.
- On desktop broadband, the app uses `PreloadAllModules`. Otherwise, a custom strategy preloads only routes with `data: { preload: true }`, after `requestIdleCallback`.
- You measure the main bundle without the admin charts.
- On a slow 3G test, the shop's JavaScript loads *after* first paint, not on the critical path.
- A `canMatch` guard stops the admin chunk being preloaded for users who aren't allowed in.

## Common mistakes

- **Preloading everything** in a 40-route app on mobile data. On a 3G phone, the first page ends up competing with downloads of admin charts the user will never open.
- **Circular lazy modules.**
- **One giant `SharedModule`** that drags all of admin into the shop bundle.
- **Preloading before you know who the user is.**
- **Stale chunks after a deploy.** A cached `index.html` or service worker points at old chunk hashes, so users get the wrong code or 404s. Cache-bust your chunks.
- **A strategy copied from a blog** that checks `route.data.preload`, but nobody set it, or a default of `true` makes everything preload in production.
- **`loadComponent` with no loading UI**, so navigation feels broken.

The root mistake is preloading without a budget, and without cache rules for hashed files. Preload the *next likely* route, measure LCP, and cache-bust chunks.

## When this isn't worth it

- A five-screen app doesn't need a custom preloader.
- Don't turn every component into a route to "micro-frontend" a monolith.
- For content sites, Speculation Rules prefetching the next URL may beat Angular preloading.
- If the real bottleneck is an API, splitting JavaScript won't help.
- Load the first, above-the-fold route eagerly. Splitting *that* one is the wrong split.
- Don't lazy-split a 3 KB utility, or split so finely that you pay for 30 waterfalls.
- Skip fancy strategies until the network panel shows a real contention problem.
