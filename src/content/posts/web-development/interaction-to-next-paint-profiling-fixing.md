---
title: "Interaction to Next Paint: Profiling and Fixing Slow Interactions"
slug: "interaction-to-next-paint-profiling-fixing"
description: "A practical walkthrough of measuring Interaction to Next Paint and the concrete techniques for cutting down long input handlers that cause it."
publishedAt: "2026-08-25"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Performance
  - Core Web Vitals
  - INP
  - JavaScript
---

Interaction to Next Paint (INP) replaced First Input Delay (FID) as a Core Web Vital. FID only measured how long it took before your click handler *started*. It ignored how long the handler took to run, and the drawing work after it. So a click that took 400 ms to update the screen could get a great FID score. INP catches that, which makes it a more honest measure of the lag users actually feel.

## What INP measures

For each interaction, INP measures the full time from the input (a click, tap or key press) to the next frame the browser draws in response. It does this for every interaction during the whole visit, then reports roughly the worst one. (Strictly, it uses a high percentile, so one freak outlier doesn't decide the score.)

- **Good**: under 200 ms.
- **Poor**: over 500 ms.

```javascript
// PerformanceObserver for 'event' entries surfaces individual slow interactions
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.duration > 200) {
      console.log(`Slow interaction: ${entry.name}, ${entry.duration.toFixed(0)}ms`);
    }
  }
}).observe({ type: 'event', durationThreshold: 40, buffered: true });
```

This snippet logs any interaction that takes longer than 200 ms, so you can see which ones are slow.

## Finding the slow part

The Performance panel in Chrome DevTools records interactions and splits each one into three parts. Each part has a different fix:

1. **Input delay**: the main thread was busy with something else when the user clicked. Find what unrelated work was running at that moment.
2. **Processing time**: your handler itself is slow. Make it do less, or split it up.
3. **Presentation delay**: the time to draw the result after the handler finishes. This usually means the handler's DOM changes caused expensive layout or painting.

## Breaking up long handlers

A handler that does everything in one go stops the browser from drawing anything until it's completely finished, even if the user only needed to see the result of the first line:

```javascript
// blocks the next paint until all of this finishes
button.addEventListener('click', () => {
  updateUI();          // fast, and this is what the user is waiting to see
  logAnalytics();       // slow-ish, and irrelevant to the visible result
  recalculateReport();  // genuinely expensive
});
```

`scheduler.yield()` hands control back to the browser for a moment, so it can draw before carrying on. `setTimeout(fn, 0)` does a similar job and works in more browsers:

```javascript
button.addEventListener('click', async () => {
  updateUI(); // paint-critical work happens first, synchronously

  await scheduler.yield?.() ?? new Promise(r => setTimeout(r, 0));

  logAnalytics();
  recalculateReport();
});
```

The order matters as much as the yield. Do the visible work first, then yield, then do the rest. Yielding before the visible update achieves nothing.

## Debouncing work that runs on every key press

Some handlers run on every keystroke, like filtering a list or checking a form field as you type. Instead of trying to make the whole handler fast, show the typed text immediately and wait for a short pause before doing the expensive part. This is called debouncing:

```javascript
let timeoutId;
input.addEventListener('input', (e) => {
  updateInputValue(e.target.value); // instant visual feedback, every keystroke
  clearTimeout(timeoutId);
  timeoutId = setTimeout(() => runExpensiveFilter(e.target.value), 150); // debounced
});
```

## React and other frameworks

In component frameworks, a common cause of bad INP is a click that updates state high up in the tree, so a large part of the page re-renders, including parts that didn't change. Split the state so a click only re-renders what actually changed. This often fixes problems that look like "the framework is slow" but are really "too much is re-rendering".

As with any performance problem, profile first. The fixes for input delay, processing time and presentation delay are different enough that guessing wastes effort.

## A real way this goes wrong

A team blames slow INP on the network. A profile shows the real cause: a 180 ms `JSON.parse` on the main thread right after the click. On top of that, `requestAnimationFrame` work is piled into the same turn, and a third-party script runs long tasks.

The mistake was not measuring the handler. The fix: split up the work, push anything not needed for the screen until later, and check what third-party scripts are doing.

## When not to bother

- If the click is meant to do a full page navigation, INP tuning isn't the point.
- Don't add yields to a handler that only takes 2 ms.
- Only start profiling when real-user (field) INP is actually bad.
