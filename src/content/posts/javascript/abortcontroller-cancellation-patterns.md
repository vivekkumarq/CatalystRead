---
title: "AbortController: Cancellation That the Rest of the Stack Can See"
slug: "abortcontroller-cancellation-patterns"
description: "How to cancel fetches, timeouts, and composed async work with AbortSignal, without leaking listeners or racing the next request."
publishedAt: "2026-08-08"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - JavaScript
  - Async/Await
  - Fetch
  - Frontend Engineering
---

A `fetch` you can't cancel is a leak. The user has already navigated away, React has already removed the component, and yet the response still arrives, parses its JSON and calls `setState`.

`AbortController` is the browser's built-in answer. It gives you a **signal** object that you pass down to every layer of your code, so any of them can be told to stop. Think of it as a shared "stop" button. The API is small. Almost all the bugs come from how people share one controller between overlapping requests.

## One controller per operation in progress

The pattern is:

1. Create a new controller when the operation starts.
2. Pass its `signal` into `fetch`, and into any timeout you control.
3. Call `abort()` when something happens that should win: a new keystroke, the component unmounting, or a route change.

Never reuse a controller that has already been aborted. Once aborted, it stays aborted forever.

```javascript
let inflight = null;

export function search(query) {
  inflight?.abort();
  const controller = new AbortController();
  inflight = controller;

  return fetch(`/api/search?q=${encodeURIComponent(query)}`, {
    signal: controller.signal,
  })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .finally(() => {
      if (inflight === controller) inflight = null;
    });
}
```

When a request is aborted, `fetch` rejects with an `AbortError`. At the UI level, it's usually right to quietly ignore that error. If you log it as a failed search, on-call engineers learn to ignore search errors, including real outages.

## Timeouts should abort, not race

To add a timeout, call `abort()` on the same signal the `fetch` is already using. `AbortSignal.timeout(ms)` does this for you where it's supported, or you can use a `setTimeout` that calls `abort()`.

Don't use `Promise.race` against a timer. That only stops *you* waiting. The request itself keeps running in the background. Aborting the signal actually stops the request, and gives the server a chance to stop too.

```javascript
const controller = new AbortController();
const t = setTimeout(() => controller.abort(), 8_000);
try {
  const res = await fetch(url, { signal: controller.signal });
  return await res.json();
} finally {
  clearTimeout(t);
}
```

## Combining signals

Sometimes there's more than one reason to cancel. A modal might cancel its request because the user closed it *or* because the whole page layout was torn down. `AbortSignal.any` (in newer runtimes), or a small helper, creates a signal that aborts when either parent aborts.

The rule to keep: **cancellation flows down, never up.** A parent cancelling should cancel its children. A deeply nested child should never be able to kill the whole page.

When you add event listeners for the duration of a request, pass `{ signal }` to `addEventListener`. Then aborting also removes the listener. Without that, you leak handlers on DOM elements that live longer than the request.

The mental model: every tree of async work has a deadline or a cancel signal, and leaving that tree always cancels everything inside it. Once that's true, bugs like "an old response wrote into the wrong row" mostly stop happening.

## Examples

**Typeahead search:** each keystroke aborts the previous `fetch`. The React effect's cleanup function calls `controller.abort()`. The search code treats `error.name === "AbortError"` as "do nothing".

**A page with several widgets:** one page-level controller is passed to three widgets, so a route change cancels uploads, maps and polling all at once. Each widget makes its own controller and combines it with the parent's using `AbortSignal.any([parent.signal, local.signal])` where that's supported.

```javascript
useEffect(() => {
  const c = new AbortController();
  load(id, c.signal);
  return () => c.abort();
}, [id]);
```

## Common mistakes

- **Reusing one controller for unrelated requests in a row.** After the first abort, the second request starts out already cancelled. Worse, a single shared controller means aborting one thing kills every unrelated request on the page.
- **Not aborting the previous request at all.** A slower, older search response arrives last and overwrites the newer results.
- **Forgetting `{ signal }` on `addEventListener`**, which leaks listeners.
- **Catching every error and showing a toast**, so a normal abort looks like a failure to the user.
- **Assuming abort stops the server.** In Node, aborting may not stop work on the server if the HTTP client that received the signal isn't the one doing the work.
- **A race between `abort()` and `then()`.** If the response body already arrived, it can still be parsed after you abort. Check `signal.aborted`, or use a "cancelled" flag, before calling `setState` after unmount.
- **Two timeouts at once.** `AbortSignal.timeout` plus your own manual timeout aborts twice and makes the logs confusing.

## When not to use it

- Cancelling won't make a 30-second query fast. Fix the query.
- Don't abort a payment request unless the API is idempotent (safe to repeat) and you know the server really stopped. Keep writes explicitly confirmed.
- If you use React Query or SWR, use their own cancellation features instead of managing controllers yourself.
- If a static page makes one fetch, you don't need this.
- WebSockets are closed with `close()`, not with fetch abort.
- Cancelling jobs in a queue needs its own protocol (a cancel message plus the worker checking for it), not a browser signal.

Use it for reads that can go stale and for navigation.

## Checklist

- Each operation in progress gets a fresh controller. Aborted controllers are never reused.
- Timeouts abort the same signal `fetch` uses, and the timer is cleared in `finally`.
- `AbortError` is ignored at the UI level, not reported as an outage.
- Listeners use `{ signal }`, so aborting removes them.
