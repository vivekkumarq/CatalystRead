---
title: "Profiling React Apps with the DevTools Profiler"
slug: "react-devtools-profiler-guide"
description: "A practical guide to using the React DevTools Profiler to find unnecessary re-renders and expensive commits before reaching for memoization."
publishedAt: "2026-06-16"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Performance
  - Developer Tools
  - Debugging
---

If you sprinkle `React.memo` and `useMemo` across a codebase without measuring first, you end up with code that's harder to read and no faster. Memoization has its own cost, the comparison it runs every time. On a component that wasn't the bottleneck, it's pure overhead.

The **Profiler** tab in React DevTools answers the question "what's actually slow?" before you change anything. Reading it correctly is the difference between a targeted fix and guesswork.

## Recording a profile

1. Open the Profiler tab and click record.
2. Do the interaction you think is slow: typing in a search box, opening a panel, scrolling a list.
3. Stop recording.

Each time React updates the screen, it makes a **commit**. The **flame graph** shows every component that rendered during a commit, with each bar's width showing how long it took.

You can also measure in code with the `Profiler` component, which is handy for automated regression checks outside DevTools:

```jsx
// wrap a suspect subtree in the Profiler API for programmatic measurement,
// useful for automated regression checks outside the DevTools UI itself
import { Profiler } from 'react';

function onRenderCallback(id, phase, actualDuration) {
  if (actualDuration > 16) {
    console.warn(`${id} took ${actualDuration.toFixed(1)}ms during ${phase}`);
  }
}

<Profiler id="SearchResults" onRender={onRenderCallback}>
  <SearchResults query={query} />
</Profiler>
```

The 16 ms threshold isn't random. It's roughly the time budget for one frame at 60 frames per second. Anything slower is likely to drop frames during the interaction.

## Reading the flame graph correctly

- **Width** shows render time.
- **Colour** (in the default theme) shows relative cost within that commit. Yellow and orange bars are the ones worth investigating.
- **Gray** bars mean the component didn't render in that commit. That's useful for confirming `memo` is doing its job.

The trap: a wide bar on a *parent* doesn't necessarily mean the parent's own code is slow. Usually it means everything underneath it re-rendered too, and the parent's bar includes the whole subtree.

Click into the commit and check each child's own bar before deciding the parent needs fixing. The expensive component might be three levels down.

## "Why did this render?"

Click any bar, and the sidebar tells you why that component re-rendered:

- its props changed,
- its state changed, or
- its parent re-rendered and nothing (no memo boundary) stopped it.

This is often more useful than the timing, because it points straight at the fix:

- If it re-rendered *only* because its parent did, and its props are the same objects as before, wrapping it in `memo` will genuinely help.
- If it re-rendered because a prop's value really changed, no memoization will fix it. The fix is further up: did that prop really need to change?

## The ranked view

Instead of one commit's flame graph, the **ranked** view lists every component from the whole recording, sorted by total render time. It's the fastest way to find the single component responsible for most of the cost, rather than eyeballing commits one by one.

## A workflow that avoids wasted memoization

1. Record *before* touching any code.
2. Find the slow commit, and the slow component inside it (not just the widest bar).
3. Check the "why did this render" reason.
4. Only then choose a fix: `memo`, `useMemo`, moving state down closer to where it's used, or splitting a component so unrelated state stops forcing siblings to re-render.
5. Record again, and confirm that specific commit actually got faster.

Profiling before and after is what turns a plausible-sounding optimization into a proven one.

## An example

You record a click on "Sort". The flame graph shows `App`, then `Table`, then 500 `Row`s. The ranked view puts `Row` at the top. The sidebar says its props "changed", because a `style={{}}` object is created fresh on every render.

You move the style object out of the render, profile again, and the `Row` commits drop. Tools like why-did-you-render, or the React Compiler, can then confirm it stays fixed.

For INP (how quickly the page responds to input), also look at the browser's Performance panel. The DevTools Profiler shows React commits, not painting.

## Common mistakes

- Profiling a production build without the profiling build enabled, so information is missing.
- Recording 60 seconds of nothing happening.
- Treating yellow as "slow" without reading the actual milliseconds.
- Comparing two profiles that used different amounts of data.
- Forgetting the extra commit caused by Strict Mode's double render in development.
- Arguing over 0.2 ms.

## When the Profiler is the wrong tool

- It won't show CSS layout or network time.
- For memory allocation, use the browser's Memory panel.
- For server rendering time, use server logs.
- If the app isn't React, use a different profiler.
- Don't profile a Redux DevTools time-travel session as if it were real user traffic.
- Lighthouse can't replace a commit flame graph when the question is "why did `Table` render?"
