---
title: "How React Decides to Re-render"
slug: "react-rendering-mental-model"
description: "Renders are not DOM updates. Understand what actually triggers a render, what reconciliation does, and when memoization earns its keep."
publishedAt: "2026-07-28"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - JavaScript
  - Performance
  - Frontend Engineering
---

Half of the folklore about React performance comes from mixing up two different things:

- **Rendering**: React calling your component function.
- **Committing**: React actually changing the DOM.

Once you separate them, most of the mystery goes away.

## What makes a component render

A component re-renders when:

1. **its own state changes** (`useState` or `useReducer`),
2. **its parent re-renders**, or
3. **a context it reads changes.**

"Props changing" isn't a separate trigger. Props are just arguments the parent passes in during *its own* render. That's why a state change near the top of the tree cascades: by default, every component below it renders too, whether its props changed or not.

```jsx
function Dashboard() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      <Clock value={now} />
      <ExpensiveReport />   {/* re-renders every second, for no visible reason */}
    </>
  );
}
```

## Renders are cheap, commits are not

When a component renders, React gets a new tree of elements and compares it with the previous one. Only real differences reach the DOM.

So `ExpensiveReport` above re-renders every second, but if its output hasn't changed, the DOM isn't touched.

Rendering still isn't free, though. It's JavaScript running. For most components it takes microseconds and doesn't matter. It starts to matter when the render itself does heavy work: big lists, expensive calculations or deep trees.

## Three fixes, in order

When a cascade of renders really is expensive, try these in this order.

**1. Move state down.** The cheapest fix is a change of structure. State that lives lower in the tree causes smaller cascades:

```jsx
function Dashboard() {
  return (
    <>
      <TickingClock />      {/* interval state lives here now */}
      <ExpensiveReport />   {/* never re-renders */}
    </>
  );
}
```

**2. Pass content in as `children`.** The `children` elements are created by whoever writes the JSX. If *that* component didn't re-render, the `children` are exactly the same objects as last time, so React can skip them:

```jsx
function TickingBorder({ children }) {
  const [tick, setTick] = useState(0);
  // ...ticking logic...
  return <div className={tick % 2 ? 'pulse' : ''}>{children}</div>;
}
```

**3. `React.memo` and friends.** Only reach for these when structure can't solve it. `memo` makes React compare props before rendering. `useMemo` and `useCallback` then keep those props as the same objects between renders.

Think of memoization as a contract. A single unstable prop, like a fresh object literal or an inline arrow function, quietly breaks it.

## The compiler changes the default

The React Compiler automates fix number 3. It memoizes components and values automatically wherever it can prove that's safe.

What it doesn't change is the *model*. State still triggers renders, renders still cascade, and rendering is still separate from committing. Structural fixes (where state lives, how components are composed) are still better than memoization, because they remove work instead of caching it.

## Key takeaways

- Renders are function calls. Commits are DOM changes. Measure before assuming either one is your problem.
- Only state changes (and context changes) start a cascade. Parents drag their children along by default.
- Prefer restructuring (state down, content up) over memoizing.
- Memoization only works while every prop stays the same object. Treat that as a rule to protect, not something to sprinkle around.

React performance is mostly about **where your state lives**. Get that right, and the rest is usually noise.

## More details

- A `setState` with the same primitive value as before is skipped.
- A context change re-renders every component that reads that context.
- To see renders, log them with a simple `useEffect` in development, or use the Profiler.
- If a memoized child only needs an ID, pass `user.id` instead of `user`. Then a new `user` object with the same ID won't break the memo.

## Common mistakes

- Blaming React for slowness that's really caused by CSS.
- Passing new objects or functions as props, which breaks memo.
- A single context holding everything, so any change re-renders the whole tree.
- Keeping state high up just because it's convenient.
- Treating Strict Mode's double call in development as a real double fetch in production.
- Thinking `useMemo` skips the component function. It doesn't, and it certainly doesn't skip the parent.
- Mutating state in place, so React thinks nothing changed and the UI goes stale.
- Adding a dozen memos that still fail, because every prop is a new object on each render.

The fix: keep prop identities stable, split up large contexts, and use the Profiler to see *why* a child rendered.

## When this model isn't enough

- A mental model doesn't replace measuring. Start with Profiler evidence.
- Don't memo everything.
- Lifting state up is the wrong move if it makes a huge tree re-render. Keep state close to where it's used.
- Concurrent rendering adds "React may render without committing". If you still think in old class-component terms like `componentWillReceiveProps`, update your model.
- Server Components don't re-render on the client in the same way.
- For parts of the page not built with React, this model doesn't apply.
