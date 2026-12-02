---
title: "React Compiler: Automatic Memoization and the Rules It Still Needs You to Follow"
slug: "react-compiler-automatic-memoization"
description: "What the compiler memoizes, which useMemo calls become redundant, and the purity rules that make it bail out of a component."
publishedAt: "2026-09-07"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Performance
  - Compilers
  - Frontend Engineering
sources:
  - title: "React Compiler"
    publisher: "React Documentation"
    url: "https://react.dev/learn/react-compiler"
---

For years, the advice for slow React apps was to sprinkle `useMemo`, `useCallback` and `React.memo` around until the profiler went quiet. **Memoization** means remembering a result so it doesn't have to be worked out again.

The **React Compiler** (the work once called "React Forget") reads your function components and adds memoization automatically wherever it can prove a value is safe to reuse.

The promise isn't "you'll never think about renders again". It's "stop writing dependency arrays that lie".

## What it's allowed to cache

The compiler assumes your components are **pure**: given the same props, state and hook results, they produce the same JSX and schedule the same side effects.

It may give up (bail out) on a component and leave it unoptimized if the component:

- changes a prop object during render,
- reads `Date.now()` to decide what to render,
- writes to a ref during render in a way that affects the output.

When it succeeds, a hand-written `useMemo` around a mapped list often becomes pointless. You can delete it, *after* confirming the compiler actually ran on that file. The ESLint plugin and the compiler's runtime logs exist for this. Deleting every memo in a codebase that isn't being compiled yet just makes it slower.

## The Rules of React are now enforced by a machine

The compiler encodes rules that people used to argue about:

- Don't change props, or values returned by hooks.
- Side effects belong in effects, event handlers or server actions, not in the render code the compiler wants to skip.
- Hooks must still be called unconditionally. The compiler doesn't let you put `useState` inside an `if`.

If a third-party component changes the arrays you pass it, wrapping it in a compiler-optimized parent won't save you. Purity is a property of the data flow through the whole subtree.

## Measure, don't believe the blog post

Compile a route, then check React DevTools ("rendered at") and the compiler's memo slots.

If a leaf component still re-renders because its parent creates a new `style={{}}` object the compiler couldn't move out, you still have a data-flow problem. It's just smaller.

Some things the compiler doesn't change:

- Keep your `key` discipline. The compiler doesn't fix list identity.
- Keep splitting huge components that do unrelated jobs. Memoizing a 2,000-line component that always changes just gives you a slower render of the same mess.

Adopt the compiler when your React version and build pipeline support it, with the lint plugin turned on from day one. Treat any remaining `useMemo` as documentation of something the compiler couldn't see, like a cache keyed by a `Map` or a stable subscription handle, not as house style.

## An example

A list parent maps over rows and passes `onSelect={() => select(row.id)}` to each one. Before the compiler, that brand-new function on every render defeated `React.memo` on every row.

After compiling, the compiler caches the callback per `row.id` when it can prove it's pure. You delete a hand-written `useCallback` that had the wrong dependencies anyway. Check with the compiler's ESLint rule, and with DevTools' render highlighting: selecting one row should no longer repaint every row.

A counterexample: `rows.sort()` during render changes the prop array in place, so the compiler bails out. Copy it first with `rows.toSorted()`.

## Common mistakes

- Writing to refs during render to store "previous props" in a way that changes the output.
- Reading `window.innerWidth` during render without subscribing to changes.
- Spreading props into a child (`{...obj}`) where `obj` is a new object every time and the compiler can't move it out.
- Libraries that change draft objects in place.
- Turning the compiler on for only some routes, so performance depends on which folder you happened to edit.
- False confidence: deleting `useMemo` in a file that isn't being compiled.
- Turning the compiler on while components still break purity (changing props, reading refs during render). Memoization then skips updates you needed, or keeps stale values.
- Deleting `useMemo` everywhere, including around a 200 ms calculation the compiler can't prove safe.

The root mistake is treating the compiler as permission to break purity. Keep rendering pure, measure, and keep manual memoization on expensive, impure spots you haven't cleaned up yet.

## When the compiler won't help

- It won't fix request waterfalls, very long lists or CSS that triggers layout over and over.
- It doesn't replace correct `key`s, or moving heavy work off the main thread.
- If your React version doesn't support it, keep memoizing by hand.
- It's the wrong tool for code that relies on impure rendering, such as old ad scripts.
- It won't save a render that produces 10 MB of output.
- For a 20-line component that rarely renders, the compiler's output is just noise.

Measure a route. Don't turn it on just because a keynote said memoization is over.

## Checklist

- The lint plugin is on wherever the compiler runs. Files that aren't compiled keep their `useMemo`.
- When the compiler bails out because of impurity, fix the component. Don't just turn the compiler off.
- Keys and list identity are unchanged. The compiler doesn't replace them.
- DevTools still shows which leaf components render after a parent's state changes.
