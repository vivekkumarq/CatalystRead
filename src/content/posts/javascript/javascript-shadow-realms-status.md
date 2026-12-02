---
title: "ShadowRealms: Where the Proposal Stands, and What Isolation You Should Use Today"
slug: "javascript-shadow-realms-status"
description: "TC39 ShadowRealm: a fresh global for untrusted JS, how it differs from iframes and workers, and why production isolation is still not 'just new ShadowRealm'."
publishedAt: "2026-09-14"
category: "JavaScript"
tags:
  - JavaScript
  - Isolation
  - TC39
  - Security
sources:
  - title: "ShadowRealm proposal"
    publisher: "TC39"
    url: "https://github.com/tc39/proposal-shadowrealm"
  - title: "HTML realm / iframe sandbox"
    publisher: "HTML living standard"
    url: "https://html.spec.whatwg.org/"
---

A **ShadowRealm** is a proposal from TC39 (the committee that designs JavaScript). It would create a **separate JavaScript global environment** with its own copies of the built-ins, such as `Array` and `Object`. Code inside it can run strings or import modules, but its built-ins are **not the same objects** as yours.

When values cross between the realm and your page, they're copied or wrapped according to the spec. Functions, for example, become wrapped functions.

The idea: you could run plugin code without handing it your `Array.prototype` to tamper with.

## This is a status report, not a how-to

Check the proposal's current stage on the TC39 GitHub repo. It has moved forward, stalled and been redesigned more than once, under names like realms, frozen realms and SES.

**Don't** build a 2026 production security boundary that only works if `new ShadowRealm()` is supported everywhere. Check real engine support. An experimental browser flag isn't a security policy.

What you can use **today** to isolate code:

- **Web Workers**: a separate event loop, data passed by copying, and no DOM access. Good for heavy computation and some untrusted code behind a narrow API.
- **Sandboxed iframes** on a different origin: isolate the DOM too, but they're heavy.
- **SES / Compartments** (from Agoric, with Lockdown): realm-like isolation built in JavaScript for some runtimes.
- **Server-side isolation** (V8 isolates, separate processes): still the honest answer when you run code from many different customers.

Even once ShadowRealm ships, you'll still need a **membrane**: a careful layer controlling exactly which of your APIs the realm can use. If you give the realm your `fetch`, it isn't cut off from the network. The proposal is about keeping JavaScript objects separate. It isn't a browser security sandbox.

## Why separate built-ins matter

If plugin code runs `Array.prototype.map = stolen`, every array in your app is affected. Separate built-ins stop that kind of attack, called prototype pollution.

They do **not** stop:

- infinite loops (you need timeouts),
- code that eats all the memory (you need isolate limits),
- misuse of powerful APIs you passed in yourself (the "confused deputy" problem).

```js
// hypothetical
const r = new ShadowRealm();
const result = await r.evaluate('1 + 1');
```

Until this is standard everywhere, that snippet is a wish.

## What to do now

Read the proposal README for its current stage, and the SES docs if you need isolation now. Then run untrusted code in a worker or a separate process.

There's a good reason language-level realms are coming. Running untrusted code directly in your page's global scope is still the bug. And status pages go out of date fast, so check the stage before you design a plugin system around this constructor.
