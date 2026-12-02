---
title: "React State Management in 2026: Signals, Stores, and Context"
slug: "react-state-management-2026-signals-stores-context"
description: "The state management debate settled into a layered answer: different tools for local, cross-cutting, and server state, not one library for everything."
publishedAt: "2026-02-19"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - State Management
  - JavaScript
  - Frontend Engineering
---

For years, "state management in React" meant choosing one library and routing everything through it. First it was Redux, then a wave of lighter alternatives.

By 2026, the question has split into three smaller questions, each with a different answer:

1. Where does state that only one part of the UI needs live?
2. Where does app-wide state live?
3. Where does data from the server live?

Treating all three the same is what made early state management advice feel so heavy.

## Local state is still just useState

The most common mistake is still putting state in a global store when only one part of the tree needs it: a form's draft, whether a dropdown is open, the active tab. If nothing outside that subtree reads it, it doesn't belong in global state, whatever library you use.

```jsx
function AccordionItem({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(o => !o)}>{title}</button>
      {open && <div className="panel">{children}</div>}
    </div>
  );
}
```

## App-wide state: Context plus a store

Context has a well-known weakness. Every component that reads a context re-renders whenever *any* part of its value changes, because Context can't subscribe to just one slice.

- **For state that's read widely but rarely changes**, like the theme, the current user or feature flags, plain Context is fine.
- **For state that changes often and is read by many components that each care about different parts**, like a shopping cart or a multi-step wizard, use a store library with **selectors**. That avoids unnecessary re-renders:

```jsx
import { create } from 'zustand';

const useCartStore = create((set) => ({
  items: [],
  addItem: (item) => set((state) => ({ items: [...state.items, item] })),
  removeItem: (id) => set((state) => ({ items: state.items.filter(i => i.id !== id) })),
}));

function CartBadge() {
  // only re-renders when items.length changes, not on every cart mutation
  const count = useCartStore((state) => state.items.length);
  return <span className="badge">{count}</span>;
}
```

The selector `state => state.items.length` is the thing Context can't easily give you. The component subscribes to one derived value, not the whole store, so unrelated updates skip it entirely.

## Signals arrived as libraries, not in React itself

**Signals** are a kind of fine-grained reactivity. A value knows exactly which parts of the UI read it, and updates only those. They were popularized by Solid, and adopted by Angular and Vue.

In React, signals arrived as libraries (Preact Signals is the most common bridge), not as a core feature. That's because React's model is "re-render and compare", not fine-grained dependency tracking.

Teams that use signals in React usually save them for values that change *very* often and need to skip React re-renders entirely, like animation values or real-time data feeds, which the DOM reads directly:

```jsx
import { signal } from '@preact/signals-react';

const mouseX = signal(0);

function Cursor() {
  // .value read here subscribes this component specifically, not the tree above it
  return <div style={{ transform: `translateX(${mouseX.value}px)` }} />;
}
```

## Server data is a different problem

The biggest shift has been recognizing that data fetched from a server is a different kind of thing from UI state. It's cached, it can go stale, and it gets refreshed on a timer or when the window regains focus.

Forcing it into a Redux-style store meant hand-building cache invalidation, de-duplication and refetching. A data-fetching library (React Query, SWR or your framework's own) already solves all of that.

Mixing the two in one store is the pattern most likely to cause stale-data bugs, because a general state store has no idea that a value can expire.

## How it fits together

A typical React app in 2026 uses:

| Kind of state | Where it lives |
|---|---|
| Local component state | `useState` / `useReducer` |
| App-wide values that rarely change | Context |
| App-wide values that change often | A lightweight store with selectors |
| Data from the server | A data-fetching library |

Before adding a dependency, don't ask "which state library is best?" Ask "which of these four categories does this state actually belong to?"

## A real way this goes wrong

- All the app's state lives in one Context, so every keystroke re-renders the whole tree.
- A signals library gets added alongside Redux *and* a server cache, and now three sources disagree about what's in the cart.

The root mistake is having too many sources of truth. Use the server cache for server data, local state for widgets, and a store only for truly app-wide client state.

## When not to reach for a library

- A global store is the wrong place for a form's draft.
- Don't rewrite everything with signals if the profiler shows the real problem is a missing `key`.
- Don't copy TanStack Query's data into Zustand.

Pick the smallest tool that matches how your state actually changes.
