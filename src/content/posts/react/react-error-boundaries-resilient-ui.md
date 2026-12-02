---
title: "Error Boundaries and Resilient UI Architecture in React"
slug: "react-error-boundaries-resilient-ui"
description: "How to place error boundaries strategically in a React tree so a single failing widget degrades gracefully instead of blanking the entire page."
publishedAt: "2026-04-21"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Error Handling
  - Architecture
  - Frontend Engineering
---

By default, an uncaught error while rendering anywhere in a React tree removes the *whole* tree from the page. A broken avatar component can take down an entire dashboard, not just its own corner.

**Error boundaries** exist to contain that damage. But most codebases either skip them, or wrap the whole app in exactly one, which is barely better than the default. The value comes from *where* you put them, not just whether you have them.

## The boundary itself

Error boundaries are still class components. There's no hook version, because `getDerivedStateFromError` and `componentDidCatch` rely on lifecycle behaviour that hooks don't expose. Most teams write one reusable version:

```jsx
class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    logErrorToService(error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? <p>Something went wrong.</p>;
    }
    return this.props.children;
  }
}
```

- `getDerivedStateFromError` switches the boundary into its "show the fallback" state.
- `componentDidCatch` is where you report the error. It receives the **component stack** alongside the error, which is often more useful than the JavaScript stack trace for finding *which instance* failed.

## Placement: limit the damage, not the whole app

Wrapping `<App>` in one boundary means any failure anywhere replaces the entire UI with a fallback. Technically resilient, practically useless.

Instead, put boundaries around independent, self-contained sections, so the rest of the page keeps working when one part fails:

```jsx
function Dashboard() {
  return (
    <div className="dashboard-grid">
      <ErrorBoundary fallback={<WidgetError name="Revenue" />}>
        <RevenueWidget />
      </ErrorBoundary>
      <ErrorBoundary fallback={<WidgetError name="Activity Feed" />}>
        <ActivityFeed />
      </ErrorBoundary>
      <ErrorBoundary fallback={<WidgetError name="Team Status" />}>
        <TeamStatus />
      </ErrorBoundary>
    </div>
  );
}
```

If `ActivityFeed` crashes on a malformed API response, the other two widgets keep rendering and stay usable. That's the real point: one section degrades, not the whole page.

## What boundaries don't catch

Error boundaries only catch errors that happen:

- while rendering,
- in lifecycle methods,
- in constructors of the components below them.

They do **not** catch errors in event handlers, async code, or server-side rendering. A `try/catch` in an `onClick` handler, or a `.catch()` on a fetch, is still your job:

```jsx
async function handleSubmit() {
  try {
    await submitForm(data);
  } catch (e) {
    setSubmitError(e.message); // boundary never sees this
  }
}
```

## Let users recover, not just see a fallback

A fallback with no way out is a dead end. Give the user a way back to a working state, with a retry button:

```jsx
function WidgetError({ name, onRetry }) {
  return (
    <div className="widget-error">
      <p>{name} failed to load.</p>
      <button onClick={onRetry}>Retry</button>
    </div>
  );
}
```

When retrying, change the `key` on the boundary's child. A new key forces React to remove the broken component completely and create a fresh one. That clears whatever internal state caused the crash. Without it, React re-renders the same broken instance and hits the same error again.

## An example

- A dashboard wraps its chart in `<ErrorBoundary fallback={<ChartDown />}>`. If the chart throws, the filters stay on screen.
- The boundary logs to your error service in `componentDidCatch`.
- A retry button remounts the chart using `key={retryCount}`.
- Errors in event handlers still need `try/catch` or a global `window.onerror`, because boundaries miss them.
- A route-level boundary catches "chunk failed to load" errors after a deploy, and shows a "refresh the page" button.

## Common mistakes

- **One boundary at the root.** A chart crash blanks the whole product, including checkout.
- **Boundaries that swallow errors** without logging them.
- **Expecting a boundary to catch an async `fetch`** inside an effect, without re-throwing the error during render.
- **Mismatches between server rendering and client errors.**
- **A fallback that itself throws.** A boundary can't catch errors in its own fallback.
- **Using a boundary as control flow** for expected outcomes like a 404.
- **Expecting event-handler errors to be caught.** They aren't.

## When a boundary is the wrong tool

- It won't catch errors in event handlers, in server actions (unless they're re-thrown during render) or in its own fallback.
- It's the wrong tool for form validation. Show validation errors normally.
- You still need `try/catch` around `await` inside an effect.
- Isolating micro-frontends from each other needs more than a React boundary: separate runtimes and CSS.
- Don't use a boundary to hide a broken deploy. Page someone and roll back.

Use boundaries around optional parts of the UI, and always report what they catch. Where a mistake could cost a user money or access, don't let a silent fallback pretend everything worked.
