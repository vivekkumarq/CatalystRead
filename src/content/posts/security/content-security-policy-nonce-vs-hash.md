---
title: "CSP Nonces versus Hashes: Shipping a Policy That Survives a Real Frontend Build"
slug: "content-security-policy-nonce-vs-hash"
description: "How to ban unsafe-inline without breaking React and Angular, when hashes beat nonces, and the report-only rollout that does not brick production."
publishedAt: "2026-09-09"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - CSP
  - XSS
  - Web Development
sources:
  - title: "Content Security Policy Level 3"
    publisher: "W3C"
    url: "https://www.w3.org/TR/CSP3/"
---

A Content Security Policy (CSP) with `script-src 'unsafe-inline'` is mostly decoration. If an XSS bug lets an attacker inject a `<script>` tag, it still runs.

There are two honest ways to get rid of `unsafe-inline`:

- **Nonces:** a fresh random value, generated for each response and placed on every trusted `<script>` tag.
- **Hashes:** a SHA-256 hash of the exact text of each inline script.

Either way, the code that produces your HTML and the policy header have to agree.

## Nonces suit pages built per request

Generate a random nonce for each response with a secure random generator, put it on every script your framework outputs, and send a header like `Content-Security-Policy: script-src 'nonce-....' 'strict-dynamic'`, or something tighter.

`'strict-dynamic'` lets a nonced script load further scripts, which helps with bundlers. It's also easy to misunderstand: if a nonced bundle is compromised, it can still load more JavaScript. Nonces don't replace keeping your dependencies clean.

**The nonce must change on every response.** A fixed nonce in a cached `index.html` on a CDN is just a public password.

## Hashes suit inline snippets that never change

```html
<script>window.__CONFIG__={api:"/api"}</script>
```

Hash exactly those bytes, whitespace included. If your build injects something like a build id into the snippet, the hash changes and the policy has to change with it. That's why hashes are painful for single-page-app shells whose HTML gets rewritten often, but fine for a tiny bootloader you control.

## Report first, then enforce

1. Start with `Content-Security-Policy-Report-Only` and a reporting endpoint (or `report-to`).
2. Fix the violations caused by your own code, like Google Tag Manager or the webpack runtime, not just the ones that look like attacks.
3. Deal with `unsafe-eval`, which often appears because some library uses `new Function`. Either replace the library or allow a narrow exception, with a comment and an expiry date.

`style-src` is its own battle, because CSS-in-JS libraries add inline styles. Many teams ship a strict `script-src` first and leave styles looser until they can nonce style tags. If script-based XSS is your real threat, that's a reasonable order.

CSP is a second line of defence, behind escaping and sanitising. It exists for the day a template forgets to escape something. If your pipeline can't rotate nonces or recompute hashes, you're not ready to enforce; stay in report-only until it can.

## When hashes win, and when nonces do

**Use hashes** when the set of inline scripts is fixed: a JSON config blob, a tiny bootloader, or email HTML generated in CI. The policy can live in a static header, and any change to a snippet breaks loudly, which is exactly the safety you want.

**Use nonces** when HTML is built per request (server-side rendering, or user-specific startup data), or when you don't know the inline tags at build time. Then the CDN has to vary the HTML and the CSP header together. The usual pattern is an edge worker that injects the same nonce into both the header and every `<script>`. A cached HTML file whose tags carry an old nonce while the header carries a new one gives users a blank white page.

`'strict-dynamic'` plus a nonce is the practical compromise for single-page apps: you nonce the bundler's entry script and let it load the chunks. Still leave untrusted hosts out of `script-src`. And remember that a compromised npm package inside the bundle is allowed by the policy; CSP doesn't replace lockfiles and code review.

## Common mistakes

- **A fixed nonce in `index.html`.** Once the file is public, attackers can put that nonce on their own injected tag. Generate a new one per response, or don't call it a nonce.
- **`unsafe-inline` alongside a nonce.** In browsers that support CSP2, a nonce switches `unsafe-inline` off for scripts. In mixed, older policies the combination is easy to get wrong. Use a nonce **or** a hash, and remove `unsafe-inline` when you enforce.
- **A report endpoint that becomes an XSS hole.** If your reports dashboard displays the violating URI without escaping it, you've built a second XSS bug. Treat reports as untrusted input.
- **Tag managers and `eval`.** Marketing tag managers often need `unsafe-eval` or extra hosts. Either put marketing tags on a separate subdomain with a looser policy, or accept that marketing JavaScript is part of your product's threat model.
- **A nonce generated once when the server starts,** then reused for every response. Anyone who saw one page can reuse it.
- **Hashing pretty-printed source** while the browser receives the minified version.
- **Adding `'unsafe-inline'` "to make Stripe work"** and leaving it forever.

## Rolling it out

1. Run report-only for two weeks on a canary host.
2. Sort the violations into your own runtime, third-party scripts, and real attack attempts.
3. Enforce for a small percentage of traffic, and watch error rates and support tickets about blank pages.
4. Keep a documented escape hatch, a header flag or config switch, so you can drop back to report-only without a full deploy if a release ships a new inline script.

## Checklist

- Every trusted inline script has a matching nonce or hash, with no fixed nonce in cached CDN HTML.
- The pipeline recomputes hashes whenever the startup snippet changes.
- `style-src` is a deliberate decision, not an accident of copying `script-src`.
- Enforcement sits behind a rollout switch, not a Friday README change.
- Exceptions are documented, each with an owner.

## When not to start here

If your app still builds HTML from untrusted strings, fix that before spending your first week on a strict CSP. Don't use nonces for static files you could simply hash. And don't do CSP for show while known XSS sinks remain. Use CSP as defence in depth, once you've stopped building HTML from untrusted input.
