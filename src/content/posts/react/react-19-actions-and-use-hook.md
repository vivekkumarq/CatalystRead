---
title: "React 19 Actions and the use() Hook Explained"
slug: "react-19-actions-and-use-hook"
description: "How React 19's actions and the use() hook simplify pending state, error handling, and reading promises or context inside components."
publishedAt: "2026-04-08"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - React 19
  - Async
  - Frontend Engineering
---

Before React 19, wiring up a form submission meant tracking `isPending` by hand, catching errors, and remembering to reset everything on success. That was three or four `useState` calls for what is really one operation.

**Actions** and the **`use()`** hook are React's answer. They move the async bookkeeping into React itself, so your components describe *what* should happen, instead of managing all the state around it.

## Actions: pending state without useState

An **action** is a function you pass to `<form action={...}>`, or run through `useTransition`. React automatically tracks whether it's still running, and treats the resulting UI update as non-urgent.

```jsx
function ProfileForm({ userId }) {
  const [error, submitAction, isPending] = useActionState(
    async (previousState, formData) => {
      try {
        await updateProfile(userId, formData.get('name'));
        return null;
      } catch (e) {
        return e.message;
      }
    },
    null,
  );

  return (
    <form action={submitAction}>
      <input name="name" />
      <button disabled={isPending}>{isPending ? 'Saving...' : 'Save'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
```

`useActionState` gives you three things from one function:

1. the latest state (here, an error message or `null`),
2. a wrapped action to pass to the form,
3. a pending flag.

Before, these were separate `useState` calls that could drift out of sync. React also resets uncontrolled form fields automatically after a successful action, which used to need a manual ref reset.

## use(): reading promises and context, even conditionally

`use()` lets a component read a promise or a context value directly while it renders. Unlike other hooks, you can call it **inside conditions and loops**, because it isn't bound by the Rules of Hooks in the same way.

```jsx
function Comments({ commentsPromise }) {
  // Suspends until the promise resolves; a parent <Suspense> shows the fallback
  const comments = use(commentsPromise);
  return comments.map(c => <p key={c.id}>{c.text}</p>);
}

function Page({ commentsPromise, showComments }) {
  return (
    <Suspense fallback={<Spinner />}>
      {showComments && <Comments commentsPromise={commentsPromise} />}
    </Suspense>
  );
}
```

While the promise is pending, the component **suspends**: it pauses, and the nearest `<Suspense>` boundary shows its fallback, here a spinner.

Rendering `Comments` only when `showComments` is true is fine with `use()`. You couldn't call `useState` or `useEffect` conditionally like that. This flexibility is on purpose: `use()` is meant to be called from render logic that already branches, not hoisted above every condition the way other hooks must be.

## Reading context without the top-of-component rule

The same freedom applies to context. You can call `use(ThemeContext)` after an early return, inside a loop or inside a helper. None of those work with `useContext`.

```jsx
function Panel({ items, collapsed }) {
  if (collapsed) return null; // early return is fine before use()
  const theme = use(ThemeContext);
  return <div className={theme.panelClass}>{items.length} items</div>;
}
```

## How they work together

Actions and `use()` fit together naturally. An action starts a change, and a sibling component reading the resulting data with `use()` suspends automatically while it's in flight. You don't need to pass a loading flag between them by hand.

The result is fewer state variables whose only job is "is this async thing done yet?", and more components that simply describe their data, letting Suspense boundaries and action pending flags handle the rest. It's a shift away from manual async bookkeeping towards declaring what data you depend on. That's closer to how server-rendered frameworks have always worked, but now built into client components too.

## A few more examples

- A form with `action={save}`, where `save` is async. A child using `useFormStatus` disables the button while it's pending.
- A child calls `use(commentsPromise)` on a promise passed down from a Server Component. If the promise rejects, the nearest error boundary catches it.
- Create the promise on the server (for example, in the layout) and pass it down. Don't create a new one during client render without caching it.
- A "like" button combines `useOptimistic` inside `startTransition` with an action, so the count updates instantly.

## Common mistakes

- **A new promise on every render.** If you create the promise during render without caching, each render makes a fresh one, so `use` keeps suspending and can trigger waterfalls of requests.
- **Breaking the Rules of Hooks around `use`.** `use()` itself may be conditional, but ordinary hooks like `useState` still can't be. Don't move them inside the same `if`.
- **Actions that aren't safe to run twice.** Users double-submit. Make the action idempotent.
- **Mixing `action` with an `onSubmit` that calls `preventDefault`** in the wrong way, which breaks progressive enhancement (the form working before JavaScript loads).
- **A rejected promise with no error boundary** to catch it.
- **Passing uncached fetch promises** from a client component.
- **No error path for optimistic updates.** The optimistic UI says "saved", the server fails, and the form never recovers. Make sure errors from actions reset the UI.

## When not to use them

- `use` doesn't replace TanStack Query in a highly interactive, client-only single-page app.
- Don't use actions for search-as-you-type GET requests.
- Class components can't call `use`.
- For a simple local toggle, plain `useState` is enough.
- If you must support browsers where form actions don't behave the way you need, keep a client-side fetch path too.
- `use` on a "thenable" that never settles will hang that part of the tree forever.

Use actions and `use()` for framework-integrated data loading and forms that you test properly.
