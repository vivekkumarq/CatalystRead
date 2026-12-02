---
title: "The View Transitions API: Native Animation Between States"
slug: "view-transitions-api-guide"
description: "Smooth page and state transitions used to require a JavaScript animation library and careful DOM choreography. The View Transitions API does it natively."
publishedAt: "2026-02-27"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - CSS
  - Animation
  - Frontend Engineering
trending: true
---

Animating between two states of a page used to be a lot of work. Think of a list item growing into a detail view, a full page navigation, or a theme switch sweeping across the screen. You had to:

1. capture how things looked before,
2. change the DOM,
3. measure how things look after, and
4. animate between the two by hand, usually with a library.

The View Transitions API moves all of that into the browser. You just change the DOM, and the browser takes a snapshot before and after and animates between them.

## The basic API, within one page

```javascript
function updateFilter(newFilter) {
  if (!document.startViewTransition) {
    applyFilter(newFilter); // fallback for unsupported browsers
    return;
  }

  document.startViewTransition(() => {
    applyFilter(newFilter); // any synchronous DOM update
  });
}
```

`startViewTransition` takes a function. It snapshots the page, runs your function (which can change anything), snapshots the page again, and cross-fades between the two. A basic transition needs no setup.

Keep the feature check at the top. Not every browser supports this yet. In those browsers the change simply happens with no animation, which is a perfectly good fallback.

## Naming elements so they move, not fade

A cross-fade is the default. The more impressive use is moving one specific element smoothly from its old position and size to its new one, like a thumbnail growing into a full detail image. You do this with `view-transition-name`:

```css
.product-thumbnail {
  view-transition-name: product-hero;
}

.product-detail-image {
  view-transition-name: product-hero;
}
```

When the old element and the new one share the same `view-transition-name`, the browser doesn't fade between them. It morphs one into the other, smoothly changing position, size and (where it can) shape. This is the "shared element transition" you see in native mobile apps, done here with two lines of CSS and no animation code.

## Changing the animation

The browser creates pseudo-elements for the before and after snapshots, and you can style them with normal CSS animations:

```css
::view-transition-old(product-hero) {
  animation: 200ms ease-out both fade-out;
}

::view-transition-new(product-hero) {
  animation: 300ms ease-out both slide-in;
}

@keyframes slide-in {
  from { transform: translateY(20px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
```

`::view-transition-old` is the "before" snapshot and `::view-transition-new` is the "after" one, for a given name. You can use `animation`, `transition` and `transform` on them like any other element.

## Transitions between pages

This also works across full page loads on the same site, not just inside single-page apps. That makes it useful for ordinary multi-page sites too:

```css
@view-transition {
  navigation: auto;
}
```

Add that rule to your CSS, and normal link clicks between pages on your site get an automatic cross-fade. You can also use `view-transition-name` to morph matching elements, like a header logo or a hero image, between the two pages.

## Respect reduced motion

A transition is an animation, so it has the same accessibility duty as any other animation:

```css
@media (prefers-reduced-motion: reduce) {
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}
```

Users who have turned on `prefers-reduced-motion: reduce` should see the change happen instantly, not a slower or smaller version of the animation. This isn't optional polish. It's a basic accessibility requirement.

## Where it fits

Use it when seeing how the old state became the new one helps the user follow what happened:

- filtering a grid,
- expanding a card,
- switching tabs,
- going from a list to a detail page and back.

Don't put it on every DOM update. If there's no meaningful link between before and after, the transition only makes the interaction slower and helps nobody understand anything.

## Common mistakes

- **Wrong element flies.** In a list where items don't have stable, unique names, the wrong row animates to the new position. Give each item a stable name.
- **Ignoring reduced motion.** Users who asked for less motion still get a 500 ms fade.
- **Huge snapshots.** Snapshotting a very large area can stutter on cheap phones. Keep the animated parts small.

## When not to use it

- If you still need to support very old browsers like IE11.
- A settings form doesn't need it.
- Don't animate content while users are trying to read it.

Use it for navigations where the motion helps people understand where they are.
