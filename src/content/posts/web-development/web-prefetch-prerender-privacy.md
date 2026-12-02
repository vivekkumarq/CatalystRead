---
title: "Prefetch, Prerender, and Privacy: Speculation That Can Leak Intent"
slug: "web-prefetch-prerender-privacy"
description: "Link rel=prefetch, Speculation Rules, and why prerendering URLs with tokens or personalization is a data leak as much as a performance win."
publishedAt: "2026-09-15"
category: "Web Development"
tags:
  - Web Development
  - Performance
  - Privacy
  - Speculation Rules
sources:
  - title: "Speculation Rules"
    publisher: "WICG"
    url: "https://wicg.github.io/nav-speculation/speculation-rules.html"
  - title: "Referrer Policy"
    publisher: "W3C"
    url: "https://www.w3.org/TR/referrer-policy/"
---

To make the next page feel instant, browsers can load it before the user clicks:

- **Prefetch** downloads the page, but may not run it.
- **Prerender** loads and runs the whole page in a hidden tab.

Sites opt in with Speculation Rules or `rel=prefetch`.

The privacy problem is simple. A prefetch is a real network request to a site the user hasn't chosen to visit yet. If the URL contains an email address, something that looks like a session token, or "the article our model thinks you'll read next", you've just told the destination (and anyone watching the network) something the user never agreed to share.

Another article on this site covers the performance side of speculation rules. This one covers privacy and credentials.

## What actually gets sent

Browsers may give a prefetch its own separate cache and fewer privileges. But it still reaches your server, and your analytics, unless you tell a prefetch apart from a real visit using the `Sec-Purpose: prefetch` header (or similar).

- If you count prefetches as reads, your numbers are inflated and marketing pixels may fire.
- Prerender can run JavaScript. A prerendered page that sends a "user viewed this" `POST` is a bug.

```html
<script type="speculationrules">
{ "prerender": [{ "where": { "href_matches": "/docs/*" } }] }
</script>
```

Rules for what to match:

- Never match `/account/*`, logout URLs, or anything containing a one-time token.
- Never prerender a third-party checkout.
- Be extra careful with other sites. A cross-origin speculative request can reveal to that other site **that the user was on yours**.

## Referrers and cookies

When a prefetch is sent, it can carry a referrer: the URL of the page the user is on. If that URL has a token in its query string, the token leaks. Set a strict referrer policy.

Browsers limit cross-site cookies in prerendered pages. Don't treat "the page is hidden" as a way around cookie consent. SameSite and CHIPS (partitioned cookies) still apply.

Respect user preferences too. `Save-Data`, reduced-data settings and some privacy modes cut down speculation. Forcing prefetch against those hints works against your users.

## A simple policy

1. Allow speculation only on public pages, like docs and marketing.
2. Block it on logged-in app pages.
3. Don't count prefetches in analytics.
4. Record `Sec-Purpose` in your logging pipeline so prefetches can be filtered out.
5. If your legal team cares about "processing data before the click", remember that speculation is processing.

## Getting started

Read the privacy section of the Speculation Rules spec and the docs on referrer policy. Then search your code for prefetched URLs with query parameters that contain personal data.

Faster navigation is no excuse to fetch a password-reset link in the background. The fastest page is still only one you were allowed to request.
