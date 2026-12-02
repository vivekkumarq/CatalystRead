---
title: "The Origin of React: UI as a Function of State"
slug: "meta-react-ui-as-a-function-of-state"
description: "How Facebook's Ads team, wrestling with cascading manual DOM updates, built React around declarative rendering and a virtual DOM diff."
publishedAt: "2026-03-04"
updatedAt: "2026-09-16"
category: "Meta"
tags:
  - Engineering at Scale
  - Meta
  - React
  - Frontend
sources:
  - title: "React"
    publisher: "Meta Open Source"
    url: "https://react.dev"
---

Before React, building a UI that stayed correct as data changed usually meant writing **imperative** code:

1. When this value updates, **find** that DOM node.
2. **Mutate** it.
3. **Remember** to update the three other places on the page that also depended on it.

Facebook's **Ads** team felt this pain directly. In their interface, a single change (like editing a targeting rule) could ripple into **a dozen different places** on screen.

Keeping all those manual DOM mutations in sync, as the app grew, was a **losing battle**. It was easy to update most of the affected DOM, but miss one spot, leaving the UI **silently out of sync** with the underlying data.

## Declarative rendering: describe the result, not the steps

**React**'s core idea was developed initially by **Jordan Walke**, shipped by Facebook's Ads team, and open-sourced in 2013.

Let developers **describe what the UI should look like for a given state**, as a **function**, instead of writing the imperative steps to transform the UI from one state to the next.

- **Instead of**: "find this node and change its text".
- **A component simply re-renders its whole description** whenever its state changes.
- **Something else** works out what actually needs to change in the real DOM.

That shifted an entire category of bugs (an inconsistent UI, because some manual update path was missed) from something developers had to get right **by discipline**, into something the framework guaranteed **by construction**.

## The virtual DOM as the practical enabler

Taken literally, re-rendering a full description on every state change sounds wasteful.

- **Real DOM operations** are comparatively expensive.
- **Re-creating the whole DOM tree** on every keystroke would be far too slow for interactive UIs.

React's answer was the **virtual DOM**:

1. A **lightweight, in-memory representation** of what the UI should look like.
2. React **diffs** it against the previous version.
3. It computes the **minimal set** of real DOM operations needed.
4. It **applies only those**.

Developers kept writing simple, declarative "just describe the current state" code. React's **diffing algorithm** did the harder work of finding an efficient real-world update underneath. Neither side had to compromise.

## Components as the unit of reasoning

Just as important as declarative rendering was **componentization**:

- breaking a UI into **self-contained pieces**,
- each owning its own logic and rendering,
- **composed** into larger interfaces.

That let large frontend codebases scale the way backend teams already broke large systems into smaller services.

A component can be **reasoned about, tested and changed largely in isolation**, without having to understand the whole page's mutation logic just to change one small part safely.

## What a mid-size team can borrow

React won because cascading DOM updates in the Ads UI had become **unmaintainable**.

The lesson isn't "rewrite the app in React". It's **making the UI a function of explicit state**, so a bug can be reproduced **from props**, not from a sequence of jQuery mutations.

Mid-size teams still have that problem in **admin tools** and **legacy dashboards**, even when the public site is already a single-page app.

## How it goes wrong

**Too little lifted state.** Lifting too little state, and then fighting the library:

- hidden mutable stores,
- direct DOM writes,
- effects that **reintroduce** the very cascade React was built to kill.

**Performance folklore.** The virtual DOM isn't free. A giant table that re-renders on every keystroke will feel **worse** than the old page.

Borrow **list virtualization** and **measured profiling**, not memos sprinkled about until the profiler goes quiet.

**Half-migrated pages.** A half-React, half-legacy page, with **two routing models** and **two CSS worlds**.

Facebook could afford a long parallel era. A 30-person product organization should **pick one seam** (one surface at a time) and **finish** it.

**Losing accessibility.** Accessibility and form semantics were easy to lose in early single-page-app culture. Treat them as **part of the state model**, not a later pass.

The idea that aged well is **unidirectional data flow**, not any particular heuristic for the virtual tree.

## What to take away

- If your codebase keeps hitting "we updated the data but forgot to update somewhere that displays it", a declarative model that derives the UI from state eliminates that whole class of bug, instead of demanding more discipline to catch it.
- A diffing layer that lets you write simple code, while it computes efficient underlying operations, is a powerful pattern beyond UI: anywhere "just redo everything" is correct, but too slow.
- Breaking a large system into self-contained, composable units (components, services, modules) makes each piece reasonable on its own, whether the domain is frontend, backend or something else.
- Sometimes the right fix for a scaling pain isn't more process, or more careful engineers. It's a different underlying model that makes the mistake structurally impossible.
