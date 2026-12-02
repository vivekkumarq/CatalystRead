---
title: "useTransition Pending UI: Showing Wait Without Blocking the Keystroke"
slug: "react-use-transition-pending-ui"
description: "isPending, startTransition, and patterns for spinners that do not steal focus or freeze the input that triggered the update."
publishedAt: "2026-08-25"
category: "React"
tags:
  - React
  - Concurrent Rendering
  - UX
  - Hooks
sources:
  - title: "useTransition"
    publisher: "React docs"
    url: "https://react.dev/reference/react/useTransition"
  - title: "startTransition"
    publisher: "React docs"
    url: "https://react.dev/reference/react/startTransition"
---

`useTransition` returns two things: `[isPending, startTransition]`.

- Wrap a `setState` (or a router navigation) in **`startTransition`**, and React treats that update as **interruptible**: it can be paused if something more urgent comes up.
- **`isPending`** stays `true` until that transition has finished rendering and been committed.

The point is **pending UI**: a dimmed list, a progress bar or an "Updating…" message, while the text field that triggered the update stays responsive, because its own update is urgent.

## Split urgent state from non-urgent state

- Keep the input's `value` in **urgent** state.
- Keep the **filtered results** in state that's updated inside `startTransition`.

If both live in one `setQuery`, and that immediately filters 20,000 rows during render, you haven't really used the API. You've put the heavy work in the wrong setter.

```jsx
const [text, setText] = useState('');
const [list, setList] = useState(items);
const [isPending, startTransition] = useTransition();

function onChange(e) {
  const v = e.target.value;
  setText(v);
  startTransition(() => setList(filter(items, v)));
}
```

`isPending` shouldn't replace the input with a spinner. It should mark the **results** as updating, for example with `aria-busy` on the list and lower opacity. A spinner over the whole page is how pending UI ends up worse than the jank it was meant to fix.

## Navigations and Suspense

React Router and Next.js navigations can be transitions. Then `isPending` means "the next screen's data isn't ready yet".

- Use **`Suspense` fallbacks** for the first load.
- Use **`isPending`** for *later* navigations, so you don't tear down the whole layout each time.

`useDeferredValue` is a close cousin. Use it when you already have one urgent value and just want a lagging copy for the heavy child component.

Don't wrap a `fetch` in a transition without also handling the promise, either with `use` in React 19 or with a query library. `startTransition` is about **rendering** priority, not the network. You can put a promise into state inside a transition, but the request still takes real time.

## Common mistakes

- **Nested transitions.**
- **`isPending` that never clears**, because an error boundary swallowed the render.
- **Libraries that call `flushSync`**, which undoes the whole point.

Test with CPU throttling turned on in DevTools. If the input still drops characters, the filtering is still running on the urgent path, or something is blocking inside an effect.

## Getting started

Read the examples in the `useTransition` reference docs. Then add `aria-busy` and a quiet, visual pending state to your results.

Good pending UI is part accessibility, part scheduling. A CSS spinner on `<body>` is neither.
