---
title: "The Core Web Vitals Optimization Playbook"
slug: "core-web-vitals-optimization-playbook"
description: "LCP, INP, and CLS each fail for different reasons. A practical, metric-by-metric playbook for diagnosing and fixing each one."
publishedAt: "2026-01-15"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Performance
  - Core Web Vitals
  - CSS
---

Core Web Vitals are three numbers that Google uses to judge how a page feels to real users. People often treat them as one "performance score", but each one measures a different problem. If you mix them up, you end up fixing the wrong thing.

- **LCP (Largest Contentful Paint)**: how long until the biggest thing on screen shows up.
- **INP (Interaction to Next Paint)**: how long the page takes to respond when you tap or click.
- **CLS (Cumulative Layout Shift)**: how much the page jumps around after you start looking at it.

Each one has its own way to find and fix the cause.

## LCP: find what is actually slow

LCP is the moment the largest visible element appears. That is usually a hero image, a big block of text or a background image. It can be slow for four different reasons:

1. The server takes a long time to respond.
2. CSS or scripts block the page from rendering.
3. The image or resource itself takes a long time to download.
4. JavaScript on the page has to run before the element can be drawn.

```html
<link rel="preload" as="image" href="/hero.webp" fetchpriority="high" />
<img src="/hero.webp" fetchpriority="high" alt="Product hero shot" />
```

Adding `fetchpriority="high"` to the LCP image is often the single most useful change you can make. Without it, the browser finds the `<img>` late, after the CSS and scripts above it, and gives it low priority. Use `preload` only for the one real LCP image. If you preload everything, all the files fight for the same bandwidth and nothing gets faster.

The most common hidden cause is a hero that is rendered in the browser. If the component fetches its content after it mounts, LCP can't happen until that network round trip finishes. Render just that piece on the server, even if the rest of the page stays client-side. This often saves whole seconds.

## INP: look at the main thread

INP measures the gap between a user's tap or click and the next time the screen updates. Unlike the older FID metric, it is measured across the whole visit, not just during page load. A bad INP almost always means a long task was blocking the main thread when the user clicked.

```javascript
function handleFilterChange(value) {
  updateUrgentUI(value); // must run before yielding

  scheduler.yield().then(() => {
    runExpensiveFiltering(value); // deferred past the next paint
  });
}
```

The idea is to split a big handler into two parts. First do the urgent bit, like showing the button as pressed or updating the input. Then hand control back to the browser so it can paint, and do the slow work after.

Third-party scripts are the other usual cause. Check what runs on every click, such as analytics beacons and tag manager listeners. You will often find a lot of blocking work that has nothing to do with your own code.

## CLS: save space before content arrives

CLS counts every time visible content moves unexpectedly. The fix is nearly always the same: know how big something will be before it loads, and keep that space free for it.

```css
.hero-image {
  aspect-ratio: 16 / 9;
  width: 100%;
}

.ad-slot {
  min-height: 250px; /* reserved even before the ad script injects content */
}
```

`aspect-ratio` stops the classic jump caused by images without a size. Setting `width` and `height` attributes on the image still works in more browsers, so it is a safe choice too.

Web fonts are the other common cause. The fallback font shows first, then the real font loads with different letter sizes and the text reflows. Use `font-display: optional`, or match the fallback's size with `size-adjust`, to stop the jump.

## Measure real users, not just the lab

Lighthouse and similar lab tools test on one device with one network. They are good for catching regressions in CI, but they don't show what real users on different phones and networks see.

Search Console scores you on field data: the Chrome UX Report, plus anything you collect yourself with the `web-vitals` library and send to your analytics. If a page scores perfectly in Lighthouse but fails in the field, the problem is usually tied to a device or network. A common example is a JavaScript bundle that runs fine on a developer laptop and badly on a mid-range Android phone.

## What to fix first

1. **LCP**, if it is failing. Users notice it most, and it is usually the easiest to diagnose.
2. **INP** next. Main-thread blocking tends to make the other metrics worse too.
3. **CLS** last. Not because it matters less, but because it is usually a cheap fix once you find the element with no size. Fixing it before the bigger problems means you keep measuring against a baseline that is still moving.

## A real way this goes wrong

A team "fixes" LCP by lazy-loading the hero image, which actually delays it. They ignore INP while a 200 ms handler runs on every click. They patch CLS with a `min-height` that is wrong on mobile. Lighthouse shows 100, but field data is red because of a heavy A/B testing script.

The mistake is chasing lab scores and the wrong metric. Instead: use real-user data, load the hero eagerly, split up long handlers, and reserve space that matches the real content.

## When this playbook doesn't fit

If your product runs inside a native app's WebView that you don't control, much of this is out of your hands. And never make the page worse for users just to improve a number. Fix the metric your real users are failing, using field data to find it.
