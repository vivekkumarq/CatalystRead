---
title: "CSRF: When You Still Need to Care"
slug: "csrf-when-you-still-need-to-care"
description: "SameSite cookies made CSRF less of a default threat, but the attack is far from dead for APIs using cookie auth, subdomains, or older browsers."
publishedAt: "2024-10-14"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - CSRF
  - Web Security
  - Authentication
---

**Cross-site request forgery** (CSRF) has a reputation as a solved problem, and for many modern apps that's roughly true.

Here's the classic attack. You're logged in to your bank. A malicious page you visit quietly submits a form to the bank's "transfer money" endpoint, and your browser helpfully attaches your bank cookie. For several years now, browsers have defaulted cookies to `SameSite=Lax`, which blocks that. The default changed the threat; it didn't remove it.

## What still breaks

**Cookies set with `SameSite=None`.** Check whether something in your stack overrides the default. Teams often set `SameSite=None` to support an embedded iframe or a cross-domain widget, and that opts the cookie straight back into the old behaviour. If any part of your login flow sets a cookie this way, that cookie is as exposed to CSRF as it was in 2015.

```
# This cookie is protected against cross-site requests
Set-Cookie: session=abc123; SameSite=Lax; Secure; HttpOnly

# This one isn't
Set-Cookie: session=abc123; SameSite=None; Secure; HttpOnly
```

**Subdomains.** `SameSite=Lax` treats requests from `evil.yourdomain.com` to `app.yourdomain.com` as same-site, because "site" means the registrable domain, not the exact address. If any subdomain hosts user-generated content, runs an old CMS, or is otherwise less locked down than your main app, it can be used to launch CSRF against everything sharing the parent domain.

**Older browsers and in-app webviews.** Older or unusual browsers, and the webviews inside mobile apps, don't reliably enforce SameSite the way current desktop Chrome and Firefox do. If lots of your traffic arrives through in-app browsers, which is common for products with heavy social media referrals, you can't assume the browser default protects everyone.

## Where the risk concentrates

**GET requests that change things.** Audit these whatever your SameSite setting. If any endpoint changes data on a `GET` (a "delete" link, or a settings toggle wired to a plain link), it can be forged in many more ways, including some that don't depend on cookies at all, like an `<img src>` pointing at it. Fix it regardless of CSRF: changes belong behind `POST`, `PUT` or `DELETE`.

**APIs that accept both cookies and tokens.** If a request carrying only a cookie counts as logged in, an attacker doesn't need the user's bearer token; the browser sends the cookie for free. Require a custom header, like `X-Requested-With` or an explicit API token, on requests that should only come from your own JavaScript. Cross-site form submissions can't set custom headers, so that closes the gap.

## A sensible baseline

For a typical app:

- Set `SameSite=Lax` on every login cookie.
- Use a **synchroniser token** (a CSRF token) on any endpoint exposed to `SameSite=None` contexts or embedded use.
- Never change state on a `GET` request.

If your app is a pure API used only by your own single-page app, with bearer tokens sent in an `Authorization` header rather than cookies, CSRF mostly doesn't apply. There's no automatic credential for a forged request to ride on. But check which kind of app you really are before deciding. "We use cookies for something" is common enough that it's worth verifying rather than assuming.

## A real way this goes wrong

One app keeps bearer tokens in `localStorage` and declares CSRF dead, and then an XSS bug steals the token. Another uses cookie sessions with `SameSite=Lax`, but has a `GET` endpoint that changes the user's email. A third sets `SameSite=None` without `Secure`.

The mistake each time is following a slogan instead of thinking about where the credential lives. Cookie sessions still need CSRF tokens, or SameSite plus no state-changing `GET`s. Bearer tokens kept in JavaScript carry XSS risk instead.

## When CSRF tokens aren't the answer

If no cookie authenticates the browser, CSRF tokens do nothing. They won't stop XSS either. And don't skip CSRF protection because you've configured CORS; they're different things. Care about CSRF whenever cookies are what log the browser in.
