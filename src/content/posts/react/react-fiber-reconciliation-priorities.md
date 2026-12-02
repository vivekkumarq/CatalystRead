---
title: "React Fiber: Lanes, Priorities, and Why Reconciliation Can Pause"
slug: "react-fiber-reconciliation-priorities"
description: "Fiber as a unit of work, lanes for updates, and how concurrent rendering uses priority without dropping your state on the floor."
publishedAt: "2026-08-24"
category: "React"
tags:
  - React
  - Fiber
  - Concurrent Rendering
  - Performance
sources:
  - title: "React Fiber Architecture"
    author: "Andrew Clark"
    publisher: "GitHub notes"
    url: "https://github.com/acdlite/react-fiber-architecture"
  - title: "React 18 working group: concurrent rendering"
    publisher: "React"
    url: "https://github.com/reactwg/react-18"
---

React's old reconciler (the part that works out what changed) was recursive. Once it started, it was hard to interrupt.

**Fiber** is the rewrite that arrived in React 16, based on notes by Andrew Clark. It turns rendering into small units of work. Each component instance becomes a **fiber**: a node in a linked tree, with pointers to its child, its next sibling and its parent ("return"), plus its pending props and a queue of updates.

Because the work is split into pieces, React can **pause** after a slice of work, let the browser handle other things, then pick up where it left off. That's what makes concurrent rendering possible.

Fiber isn't a new diffing algorithm in the textbook sense. It's a rewrite of *how the work is scheduled*, using the same "compare the old and new element trees" idea.

## Lanes, not one queue

Updates are given **lanes**, which are priority bands:

- discrete user input, like a keystroke or click, is highest,
- then default updates and transitions,
- then idle work at the bottom.

`startTransition` marks an update as non-urgent, so a keystroke can render before a heavy list filter.

The scheduler may render a tree speculatively, then throw that work away if a higher-priority update arrives. That's why there are rules about "tearing" (different parts of the UI showing different versions of the same data), and why some values need `useDeferredValue`.

```text
fiber A (App)
  child → fiber B (Input)  lane: discrete
  sibling → fiber C (List) lane: transition
```

You don't assign lanes directly in your app. You influence them through APIs: `startTransition`, `useDeferredValue` and `Suspense`.

One important limit: if *your* code blocks the main thread during render (say, parsing a large JSON file), Fiber can't pause inside your function. It can only pause **between** fibers.

## Keys still matter

Fiber didn't make `key` unnecessary. The identity of list children still decides which components get reused.

A paused render must never apply half a change to the DOM. So React builds a separate **work-in-progress** tree, then **commits** it to the DOM in a phase that runs more synchronously. Effects run after the commit.

If you measure the DOM during render, you were always doing it wrong. Concurrent rendering just makes it break more often.

## What to do with this

- When a typeahead stutters, profile it with the priority view in React DevTools.
- Move expensive updates into transitions.
- Split components so each unit of work is small.

You don't need Fiber's data structures in your head to build a to-do app. You do need them when a huge dashboard keeps fighting the input box.

## Getting started

Read Andrew Clark's Fiber architecture notes and the React 18 working group's explanations of concurrent rendering. Then wrap one heavy `setState` in `startTransition` and feel how the input responds.

The whole architecture exists so that user interaction can win. If you mark everything as urgent, you've rebuilt the old system with extra trees.
