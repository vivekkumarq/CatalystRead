---
title: "Form Handling with Server Actions and Progressive Enhancement"
slug: "react-server-actions-progressive-enhancement-forms"
description: "How React server actions let forms work before JavaScript loads, and the patterns needed to layer client-side validation and pending state on top."
publishedAt: "2026-06-30"
updatedAt: "2026-09-16"
category: "React"
tags:
  - React
  - Server Actions
  - Forms
  - Progressive Enhancement
---

A form built with an `onSubmit` handler and `preventDefault()` only works once JavaScript has loaded and run. On a slow connection, or if a script fails to load, that form is just dead HTML.

**Server actions** flip the default. A `<form action={serverFunction}>` works as a real HTML form first. Client-side JavaScript then improves it, instead of being required for it to work at all. This approach is called **progressive enhancement**.

## The baseline: a form that works without JavaScript

A server action is a function marked `'use server'`. A form's `action` prop can point straight at it. If JavaScript hasn't loaded yet, the browser submits the form as a normal POST.

```jsx
// actions.js
'use server';

export async function createComment(formData) {
  const text = formData.get('comment');
  if (!text || text.trim().length === 0) {
    return { error: 'Comment cannot be empty' };
  }
  await db.comments.insert({ text });
  revalidatePath('/posts/current');
}
```

```jsx
import { createComment } from './actions';

function CommentForm() {
  return (
    <form action={createComment}>
      <textarea name="comment" required />
      <button type="submit">Post</button>
    </form>
  );
}
```

With no client JavaScript at all, this form works. The browser submits it, the server handles it, and the response page shows the result.

That's your floor. Check it by actually turning off JavaScript in DevTools and trying the flow.

## Adding a pending state with useFormStatus

Once JavaScript is available, `useFormStatus` lets a submit button know whether its form is submitting, without passing props down by hand.

One catch: it must be called from a component *inside* the `<form>`, not from the component that renders the form:

```jsx
import { useFormStatus } from 'react-dom';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Posting...' : 'Post'}
    </button>
  );
}

function CommentForm() {
  return (
    <form action={createComment}>
      <textarea name="comment" required />
      <SubmitButton />
    </form>
  );
}
```

## Showing validation errors from the server

`useActionState` wraps the action and feeds its return value back to you as state. That's how the `{ error: '...' }` returned by `createComment` gets shown on screen:

```jsx
import { useActionState } from 'react';

function CommentForm() {
  const [state, formAction] = useActionState(createComment, null);

  return (
    <form action={formAction}>
      <textarea name="comment" required />
      {state?.error && <p role="alert">{state.error}</p>}
      <SubmitButton />
    </form>
  );
}
```

## Client validation is a bonus, not the guard

Add native HTML attributes like `required`, `pattern` and `minLength`, so validation works even without JavaScript. Treat any JavaScript validation as a faster feedback loop on top, never the only line of defence.

A malicious or buggy client can always send a raw POST that skips your JavaScript checks. So the check **inside the server action** isn't optional polish. It's the actual security boundary. Everything else is just for a nicer experience.

## An example

- A `<form action={updateEmail}>` works without JavaScript: it POSTs, the server validates, then redirects with a one-time "flash" message in a cookie.
- With JavaScript, the same action runs without a full page reload, and `useFormStatus` shows it's pending.
- A hidden `_intent` field tells "save" apart from "delete".
- A hidden idempotency key lets retries happen safely, without creating duplicates.

Test with Playwright twice: once with JavaScript turned off, and once with it on.

## Common mistakes

- Actions that only work through a client `fetch`, with an empty native `action`. If JavaScript fails, the change can't happen.
- Trusting hidden fields the user can edit, like a price.
- CSRF risk, if you mix cookie auth with loose CORS settings.
- Returning huge payloads from actions.
- Not revalidating, so the page keeps showing old data.
- Double submits.
- File uploads with no size limit.
- Using GET forms for changes, because "it worked in the demo".

The root mistake is treating enhancement as optional and security as client-side. Validate on the server, use real forms for critical paths, and revalidate after changes.

## When server actions are the wrong tool

- A rich canvas editor isn't a form.
- Search-as-you-type shouldn't call a server action on every key.
- A high-frequency slider isn't a good fit.
- If mobile apps or third parties also use your backend, keep a shared API with a clear contract, not only framework actions.
- Progressive enhancement isn't worth fighting for in a WebGL game.
- Don't replace a well-tested REST layer overnight for one form.

Use server actions for your own app's data changes, especially where a no-JavaScript fallback matters.
