---
title: "Angular Hydration and Event Replay: Making SSR Clicks Count"
slug: "angular-hydration-event-replay"
description: "Non-destructive hydration, event replay, and the mismatches that force a full client rebuild, plus incremental hydration for heavy islands."
publishedAt: "2026-09-01"
category: "Angular"
tags:
  - Angular
  - SSR
  - Hydration
  - Performance
sources:
  - title: "Hydration"
    publisher: "Angular docs"
    url: "https://angular.dev/guide/hydration"
  - title: "Event Replay"
    publisher: "Angular docs"
    url: "https://angular.dev/guide/hydration#event-replay"
---

With server-side rendering (SSR), the server sends HTML and the browser paints it straight away. Then the JavaScript loads, and Angular has to **attach** itself to that existing page without throwing it away.

- **Non-destructive hydration** means Angular reuses the DOM nodes the server already sent, instead of rebuilding them.
- **Event replay** records clicks that happen *before* Angular's event listeners exist, then replays them once hydration finishes. So a fast user isn't ignored.

Without replay, "I clicked Add and nothing happened" is a hydration bug, not a product bug.

## A mismatch is the serious failure

Say the server rendered "Hello", but the browser's first render wants different text, because of time zones, random IDs or `Date.now()` in the template. Angular may then throw that node away and rebuild it. That costs performance, and can lose replayed events.

Make the browser's first render match the server's **exactly**:

- Turn on `provideClientHydration()`.
- Keep `@if` branches stable between server and browser.
- Never use `Math.random()` in templates.
- Use transfer state (`TransferState` or `httpTransferCache`), so the browser doesn't fetch the same data again and flash.

```ts
provideClientHydration(withEventReplay());
```

Event replay works by adding a listener at the document level during startup, using a small script. Be aware that third-party scripts which stop event propagation can swallow events before replay sees them.

Test it: throttle the CPU and click buttons while the page is still loading.

## Incremental hydration

Newer Angular versions can hydrate parts of the page **on demand**: when the browser is idle, when a part scrolls into view, or when the user interacts with it. Heavy widgets further down the page stay as plain HTML until they're needed.

Mark those components explicitly. Put a boundary in the wrong place and you either hydrate too much, or a part never becomes interactive.

Two common mismatch traps:

- **Languages (i18n):** the server and browser must use the same locale.
- **Login state:** if the server renders anonymous HTML and the browser renders a logged-in tree, they'll never match. Render a generic shell for that part, or skip SSR for it.

## Debugging

- Turn on hydration mismatch warnings in development.
- Look for the comments Angular adds to the HTML.
- If the profiler shows a full client-side render after SSR, hydration failed and Angular fell back to rebuilding everything.

## Getting started

Read the constraints in the hydration guide: no direct DOM changes before hydration, and be careful with `<body>`. Then click your main call-to-action button while the JavaScript is still downloading.

If that click is lost, either replay is off, or a mismatch destroyed the node. That one click is the whole promise of SSR for the user.
