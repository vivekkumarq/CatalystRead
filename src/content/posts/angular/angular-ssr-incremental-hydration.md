---
title: "Server-Side Rendering and Incremental Hydration in Angular"
slug: "angular-ssr-incremental-hydration"
description: "How Angular's SSR pipeline and incremental hydration reduce time-to-interactive by rehydrating the DOM in stages instead of all at once."
publishedAt: "2026-04-02"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - SSR
  - Hydration
  - Performance
---

Full hydration has always been the awkward part of Angular server-side rendering (SSR).

The server renders real HTML quickly. But then the browser still has to walk the whole component tree, run change detection again, and reattach every event listener before the page actually responds. On a large dashboard, that walk is expensive. Users stare at a page that *looks* interactive but isn't yet.

**Incremental hydration** changes this. It ties hydration to the same triggers that already drive `@defer` loading, so each part of the page becomes interactive only when it's needed.

## Why full hydration falls short

`provideClientHydration()` on its own gives you **non-destructive hydration**. Angular reuses the DOM the server sent, instead of tearing it down and rendering again, so you avoid a layout flash.

But it's still all or nothing. Every component gets hydrated on load, including the pricing calculator nobody scrolls down to. That wastes CPU on phones, where it matters most, and directly increases Total Blocking Time.

## Setting up incremental hydration

Incremental hydration builds on `@defer` blocks. Instead of hydrating a component straight away, you tell Angular to hydrate it only when a trigger fires: `on viewport`, `on interaction`, `on idle` or a timer.

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { provideClientHydration, withIncrementalHydration } from '@angular/platform-browser';

bootstrapApplication(AppComponent, {
  providers: [
    provideClientHydration(withIncrementalHydration()),
  ],
});
```

```html
@defer (on viewport; hydrate on viewport) {
  <comment-thread [postId]="post.id" />
} @placeholder {
  <comment-thread-skeleton />
}
```

The **`hydrate on viewport`** part is the key addition. It's separate from the defer trigger, so you can render on the server straight away but hydrate lazily in the browser, or use different conditions for each.

For example, a footer widget might load `on idle`, but only hydrate `on interaction`, because nobody needs it clickable until they actually click it.

## Skipping hydration for DOM Angular doesn't control

Not everything should take part. Third-party widgets that change the DOM directly, or components that wrap non-Angular libraries like a chart canvas, will fight with Angular's hydration. Mark those with `ngSkipHydration`:

```html
<legacy-chart-widget ngSkipHydration />
```

Angular then destroys and re-renders that part in the browser, instead of trying to match it up. That's exactly what you want for DOM the framework doesn't manage.

## Measuring the payoff

The metric that improves is **Interaction to Next Paint** during the initial load, not LCP. LCP is usually already good with SSR, because the server does the painting.

Measure it with a `PerformanceObserver` on `event` entries, or watch the Angular DevTools hydration overlay, which marks mismatched nodes in red.

**Mismatches are the real risk.** If the server and browser render different content for the same node, hydration falls back to a full re-render for that part, and you lose the benefit entirely. Common causes:

- a `Date.now()` call in a template,
- content behind an `isPlatformBrowser` check.

Keep template output identical on server and browser, and move browser-only logic into `afterNextRender`. Then incremental hydration stays cheap, instead of becoming a hidden cost you only notice in a profiler.

## An example

- SSR sends the article's HTML.
- The comments section is in a `@defer` block that hydrates on viewport.
- The article body hydrates immediately, so its links work.
- With incremental hydration on, parts the user never touches stay as server HTML.
- A CI test fails if a `Date.now()` in a template differs between server and browser. The fix is to move it into `afterNextRender`.
- Transfer state carries the article JSON across, so the browser doesn't fetch it again on startup.

## Common mistakes

- Invalid HTML that breaks hydration.
- `Math.random()` in templates.
- Browser-only APIs called in constructors.
- Hydrating a huge tree all at once on mobile.
- A wrong trigger, so incremental hydration never fires.
- Logged-in-only content that SSR renders as logged-out, then hydrates as logged-in, causing a flash and a mismatch.
- **Caching personalized HTML.** SSR includes a user's cart, a CDN caches that page for everyone, and other users briefly see someone else's name.
- **Deferring the one important button.** A payment widget with the submit button is deferred. Crawlers see it, but users on slow devices can't pay for several seconds.
- A random UUID in a template that wipes out a node and undoes the hydration savings.

The root mistakes are caching and defer choices that ignore personalization and interaction. Cache only public page shells, hydrate critical actions straight away, and keep SSR output deterministic.

## When SSR or incremental hydration is the wrong tool

- An app that's entirely behind a login, with no SEO needs, may skip SSR, unless you're chasing first paint.
- Incremental hydration won't fix a 3 MB client bundle.
- Don't server-render canvas games.
- If a page is one dashboard that must be fully interactive immediately, full hydration is simpler.
- For a docs site, static generation plus client "islands" may beat Angular SSR.
- Skip SSR for internal admin tools.
- Don't use incremental hydration if the deferred part is the page's only call to action.
- Don't server-render a page that immediately redirects.

Use SSR for public, cacheable page shells, and hydrate first whatever users must touch first.
