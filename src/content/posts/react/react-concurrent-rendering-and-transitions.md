---
title: "Concurrent Rendering and Transitions: What startTransition Actually Buys You"
slug: "react-concurrent-rendering-and-transitions"
description: "Concurrent rendering lets React interrupt its own work for something more urgent. Transitions are how you tell React which updates can wait."
publishedAt: "2026-04-02"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Concurrent Rendering
  - Performance
  - Frontend Engineering
---

Before concurrent rendering, React rendered in one go. Once it started rendering an update, it ran to the end, blocking the main thread the whole time.

So a big update, like filtering a list of ten thousand rows, would freeze typing in a search box until it finished. React couldn't pause the expensive render to handle the more urgent keystroke.

**Concurrent rendering** changes that. React can now start rendering, pause partway through, deal with something more urgent, and then either continue or throw away the paused work.

## You decide what's urgent

React can't guess priorities on its own. You have to mark which updates are allowed to be interrupted. That's what `startTransition` does:

```jsx
import { useState, startTransition } from 'react';

function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  function handleChange(e) {
    const value = e.target.value;
    setQuery(value); // urgent: the input must feel instant

    startTransition(() => {
      setResults(filterLargeDataset(value)); // non-urgent: can be interrupted
    });
  }

  return (
    <>
      <input value={query} onChange={handleChange} />
      <ResultsList results={results} />
    </>
  );
}
```

- **`setQuery`** is outside the transition, so it renders at normal, high priority. The input shows every keystroke immediately.
- **`setResults`** is inside `startTransition`. That tells React this update can be paused, replaced by a newer transition, or delayed if something urgent comes up.

If you type quickly, React happily throws away a stale, half-finished results render in favour of the newest one, instead of working through a queue of outdated renders.

## isPending gives you a loading signal for free

`useTransition` gives you the trigger plus a pending flag, so you can show that a non-urgent update is still running without any extra state:

```jsx
function SearchPage() {
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  function handleChange(e) {
    setQuery(e.target.value);
    startTransition(() => {
      setResults(filterLargeDataset(e.target.value));
    });
  }

  return (
    <>
      <input value={query} onChange={handleChange} />
      <div style={{ opacity: isPending ? 0.6 : 1 }}>
        <ResultsList results={results} />
      </div>
    </>
  );
}
```

Dimming the results is deliberately subtle, rather than showing a spinner. The point of a transition is that the *old* content stays visible and usable while the new content renders in the background. It isn't replaced by a loading state the way a `Suspense` fallback would be.

## useDeferredValue: the same idea, for a value

`useTransition` wraps the *update* that produces a value. `useDeferredValue` wraps the *value itself*. That's useful when you don't control where the update comes from, for example when the value arrives as a prop or from a store:

```jsx
function ResultsList({ query }) {
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => filterLargeDataset(deferredQuery), [deferredQuery]);
  return <ul>{results.map(r => <li key={r.id}>{r.name}</li>)}</ul>;
}
```

Under load, `deferredQuery` lags behind `query`, then catches up once React has spare time. It's similar to debouncing, but scheduled by React's own priority system instead of a fixed timer. So it adapts to how fast the device really is, instead of a guessed delay.

## What transitions don't do

Transitions don't make the work itself faster. `filterLargeDataset` still takes exactly as long. What changes is whether that work can block more urgent things while it runs.

If a render is expensive enough to matter, the real fix is still to do less work: virtualize the long list, move the computation off the main thread, or memoize. Transitions just stop that work from starving the interactions people notice most, like typing and clicking.

Use `startTransition` for a specific state update you've identified as expensive and non-urgent. Don't wrap every `setState` call in it.

## More examples

- **A list filter:** keep `setQuery` for the input as a normal, urgent update, and put the heavy list update inside `startTransition`. Typing stays responsive, and the list may lag by a frame. If you don't control the setter, `useDeferredValue(query)` is the alternative. The Profiler will show the list render marked as a transition.
- **Switching tabs:** wrap the tab switch in `startTransition`, so the old tab stays visible until the new one is ready, using `isPending` to show it's loading.

## Common mistakes

- Wrapping the *input's own* update in a transition, so keystrokes lag.
- Nested transitions that never get to paint.
- Assuming concurrent features work the same way in React 17. They don't.
- Using transitions to hide a 2-second network call. You still need Suspense or a pending state.
- Priority inversion: a transition updates a store that the urgent input also reads.
- Calling `flushSync` inside a transition, which fights the scheduler.

## When transitions are the wrong tool

- They won't help you render 50,000 rows. Virtualize the list.
- They don't debounce network requests. Debounce, or abort old requests.
- Don't wrap layout-critical CSS changes that must happen all at once.
- For tiny components, transitions just add noise.
- In many filter UIs, `useDeferredValue` alone is enough, without `startTransition`.
- Server Components are a separate topic from concurrent rendering on the client.
