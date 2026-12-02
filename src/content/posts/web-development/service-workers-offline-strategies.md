---
title: "Service Workers and Offline Strategies That Don't Serve Stale Garbage"
slug: "service-workers-offline-strategies"
description: "A service worker with the wrong caching strategy is worse than no service worker at all. Here's how to pick the right one per resource type."
publishedAt: "2026-03-27"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Service Workers
  - Performance
  - Progressive Web Apps
---

A service worker is a script that sits between your web app and the network. Every request your page makes goes through it, and it can decide whether to answer from a cache or from the network. Think of it as a programmable middleman.

That power cuts both ways. Choose the wrong caching strategy and users can be stuck on a broken version for weeks after you shipped the fix, because the service worker itself keeps serving the old files and never fetches the new ones. The rule is simple: pick the strategy per type of resource. Don't use one strategy for everything.

## Registering it, and the update trap

```javascript
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js');
  });
}
```

Here is the trap. When you deploy a new service worker, it installs, but it doesn't take over tabs that are already open. It waits until every tab running the old version is closed. This is on purpose: it stops two versions of your app running at once against cached files that don't match.

The downside is that a user who keeps a tab open for days keeps running old code. You have two ways to handle it:

- Listen for the new worker's `waiting` state and show the user a "new version available, reload?" prompt.
- Call `skipWaiting()` to switch immediately, but only if your app can safely change versions in the middle of a session.

```javascript
self.addEventListener('install', (event) => {
  self.skipWaiting(); // only if your app handles an in-place version swap safely
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});
```

## Cache first, for files that never change

Build files with a hash in their name, like `main.a3f9c1.js`, never change once published. If the content changes, the name changes too. So it's safe to serve them straight from the cache without asking the network at all:

```javascript
self.addEventListener('fetch', (event) => {
  if (event.request.url.includes('/assets/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request)),
    );
  }
});
```

This is where "cache first" is clearly right. An old cached file for an old hash is never wrong. It's just no longer used.

## Network first, for things that change

HTML pages and API responses need the opposite: try the network first, and only use the cache when the user is offline. If you serve a cached HTML page or API response by default, users see old content even though fresh content is available.

```javascript
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    const cache = await caches.open('dynamic-v1');
    cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw new Error('Offline and not cached');
  }
}
```

## Stale-while-revalidate, for the middle ground

Some content should feel instant but doesn't have to be perfectly fresh, like a product list or a blog index. Serve the cached copy straight away, and fetch an update in the background for next time:

```javascript
async function staleWhileRevalidate(request) {
  const cache = await caches.open('swr-v1');
  const cached = await cache.match(request);

  const fetchPromise = fetch(request).then((response) => {
    cache.put(request, response.clone());
    return response;
  });

  return cached || fetchPromise;
}
```

People often use this as their default because it always feels fast. But it's the wrong choice when stale data causes real harm: a price, a stock count, or what a user is allowed to see. Use network first for those.

## Version your caches

Every deploy that changes what's cached needs a new cache name, and the old caches must be deleted when the new worker activates. Otherwise storage keeps growing forever with files from builds that no longer exist:

```javascript
const CACHE_VERSION = 'app-v14';

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
});
```

## Offline doesn't mean everything works

Real offline support means deciding, feature by feature, what keeps working and what fails clearly:

- Browsing a cached product catalog offline is doable.
- A checkout that needs a live payment API is not. The honest answer is a clear "you're offline, this needs a connection" message, not a form that silently fails to submit.

Use `navigator.onLine` and the `online` and `offline` events to show the user their connection state up front, instead of letting them find out through a failed request.

## A real way this goes wrong

- The service worker caches `index.html` forever, so users can't escape a broken deploy.
- POST requests to the API get cached.
- The offline fallback is a blank page, and there's no way to force the new worker in.

The root mistake is a worker with no versioning. The fix:

- Precache hashed files.
- Use network first for HTML.
- Never cache requests that change data.
- Have a kill switch: a way to ship a worker that clears everything and steps aside.

## When you don't need one

If your app is an internal tool that is almost always online, a service worker mostly adds stale-file bugs. It also isn't a CDN. Skip it until you actually need offline support or caching control that you're ready to maintain.
