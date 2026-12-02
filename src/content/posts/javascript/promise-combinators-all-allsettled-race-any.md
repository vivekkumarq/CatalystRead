---
title: "Promise.all, allSettled, race, and any: Picking the Right Combinator"
slug: "promise-combinators-all-allsettled-race-any"
description: "A practical guide to choosing between Promise.all, allSettled, race, and any, with the failure modes each one is actually designed to handle."
publishedAt: "2025-07-27"
updatedAt: "2026-09-16"
category: "JavaScript"
tags:
  - Promises
  - JavaScript
  - Async/Await
  - Error Handling
  - Node.js
---

JavaScript has four functions for combining several promises into one. Each one handles failure very differently. I still often see `Promise.all` used where one failed request shouldn't bring down a whole page.

Choosing the right one isn't about memorizing the API. It's about being honest about what "partial failure" means for the work you're doing.

| Combinator | Resolves when | Rejects when |
|---|---|---|
| `Promise.all` | all succeed | any one fails |
| `Promise.allSettled` | all have finished, either way | never |
| `Promise.race` | the first one finishes, if it succeeded | the first one finishes, if it failed |
| `Promise.any` | the first one succeeds | all of them fail |

## Promise.all: all or nothing

`Promise.all` resolves when every promise succeeds. It rejects the moment any one of them fails. The others keep running in the background, but you no longer get their results.

That's right when the operations truly depend on each other. You can't show a dashboard with only three of its four required data sources.

```javascript
async function loadDashboard(userId) {
  const [profile, billing, permissions] = await Promise.all([
    fetchProfile(userId),
    fetchBilling(userId),
    fetchPermissions(userId),
  ]);
  return { profile, billing, permissions };
}
```

If `fetchBilling` throws, the whole function throws, and the caller decides what "the dashboard failed to load" looks like. That's correct when all three are needed to show anything useful.

## Promise.allSettled: get whatever worked

When one failure shouldn't sink the rest, use `allSettled`. Don't hand-write a `.catch` on each promise. It never rejects. Each result is either `{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }`.

```javascript
async function refreshAllFeeds(feedUrls) {
  const results = await Promise.allSettled(feedUrls.map(fetchFeed));

  const succeeded = results
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value);
  const failed = results
    .filter((r) => r.status === 'rejected')
    .map((r) => r.reason);

  if (failed.length) logFeedFailures(failed);
  return succeeded;
}
```

This is the right shape for "sync 40 integrations and show whichever ones worked." If you use `Promise.all` with one try/catch around everything instead, you lose track of which item failed. You get an error, not a report.

## Promise.race: first to finish wins, good or bad

`race` settles as soon as *any* promise settles, whether it succeeded or failed. People forget the "or failed" part.

A race between a fetch and a timeout rejects if the fetch fails before the timeout fires. That's usually fine, but it means `race` isn't automatically a clean timeout wrapper unless you handle both outcomes.

```javascript
function withTimeout(promise, ms) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)
  );
  return Promise.race([promise, timeout]);
}

const data = await withTimeout(fetchLargeReport(), 5000);
```

One catch: the losing promise isn't cancelled. `fetchLargeReport()` keeps running even after the timeout wins. If it later fails and nothing is listening, you get an "unhandled rejection" warning. Attach an empty `.catch` to the original promise if you don't want that noise. Better still, use an `AbortController` so the request actually stops.

## Promise.any: first success wins

`any` is like `race`, but only cares about success. It resolves with the first promise that succeeds. It only rejects if *every* promise fails, and then it bundles all the reasons into an `AggregateError`.

```javascript
async function fetchFromFastestMirror(urls) {
  try {
    return await Promise.any(urls.map((url) => fetch(url).then((r) => r.json())));
  } catch (err) {
    // err is an AggregateError; err.errors is the array of individual reasons
    throw new Error(`All ${urls.length} mirrors failed`);
  }
}
```

This is the one for redundancy: several CDNs serving the same file, several regions serving the same API, or racing a retry across replicas. Nobody cares that two of five mirrors were down if the third one answered.

## The most common mistake

The bug that keeps coming back is using `Promise.all` by default, and only switching to `allSettled` after a postmortem. Whenever you run more than two independent operations at once, ask: should one failure cancel the others? The answer tells you which combinator you need, before you write the code.

## A real way this goes wrong

- `Promise.all` over five independent APIs takes down the whole page when one ad-tracking pixel returns a 500.
- `race` is used as a timeout, but the losing request keeps running and changes state after the user has moved on.
- `any` accepts the first "success" from a flaky server that actually returned an empty body.

The root mistake is picking the wrong combinator. Use `allSettled` for independent parts of the page, cancel the losers on timeout, and define clearly what counts as success.

## When these aren't enough

- `all` is the wrong choice for optional widgets.
- `race` makes a poor timeout if you can't cancel the loser.
- None of these replace a real job scheduler.

Decide on your failure policy first, then pick the combinator.
