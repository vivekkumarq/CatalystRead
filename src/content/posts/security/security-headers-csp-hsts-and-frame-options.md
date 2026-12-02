---
title: "Security Headers: CSP, HSTS, and Frame Options, and What Each Stops"
slug: "security-headers-csp-hsts-and-frame-options"
description: "A practical walkthrough of the HTTP security headers that matter most, what specific attack each one mitigates, and how to roll them out without breaking your site."
publishedAt: "2025-12-17"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Web Development
  - Application Security
  - Browser Security
---

Security headers are one of the best deals in web security. They cost nothing but configuration, and the browser does the enforcing on every request, with no extra application code. Most sites are missing a few, not because the trade-offs are hard, but because nobody ever sat down and worked out what each one does.

## Content-Security-Policy (CSP)

CSP tells the browser which sources may supply scripts, styles, images and other resources on a page. It's the strongest single defence against cross-site scripting causing real damage, even when an injection bug exists somewhere in the app. If an attacker manages to inject a script tag pointing at an outside domain, a good CSP simply refuses to load it, because that domain isn't on the list.

```
Content-Security-Policy: default-src 'self'; script-src 'self' https://cdn.example.com; object-src 'none'; base-uri 'self'
```

The trap is switching on a strict policy straight in production and breaking the site, because most real apps load scripts and styles from more places than anyone remembers.

Roll it out in steps:

1. Start with `Content-Security-Policy-Report-Only`, which logs violations without blocking anything.
2. Read the reports and adjust the policy.
3. Only then switch to enforcing mode.

Avoid `unsafe-inline` and `unsafe-eval` in the final policy where you can, because they undo much of CSP's protection. For inline scripts you really can't move to files, use nonces or hashes.

## Strict-Transport-Security (HSTS)

HSTS tells the browser never to use plain HTTP for your domain again, for a set period. From then on, the browser upgrades every HTTP request to HTTPS before it even leaves the computer.

That closes a specific gap. When a user first types your address, the first request might go over plain HTTP before any redirect to HTTPS. An attacker on the same café Wi-Fi could intercept that request, serve a fake page, or strip the encryption from the session.

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

Roll it out gradually:

- **Start with a short `max-age`** and increase it as you confirm every subdomain really supports HTTPS. `includeSubDomains` applies to everything under your domain, and a subdomain still on plain HTTP becomes unreachable until it's fixed.
- **Add `preload` last.** It submits your domain to a list built into browsers, protecting even a user's very first visit. But it's effectively permanent: removal takes months to reach users. Only add it once HTTPS is fully and reliably in place everywhere.

## X-Frame-Options and frame-ancestors

These stop other sites from loading your pages inside an iframe. That's the main defence against **clickjacking**, where a malicious site lays your page invisibly under a fake interface and tricks users into clicking buttons or submitting forms they never meant to touch.

```
X-Frame-Options: DENY
Content-Security-Policy: frame-ancestors 'none'
```

CSP's `frame-ancestors` is the modern replacement and gives finer control. For example, it can allow specific trusted partners to embed a widget while blocking everyone else. Set both headers to keep protecting the few older browsers that don't support `frame-ancestors`.

## A few more worth five minutes

- **`X-Content-Type-Options: nosniff`** stops browsers guessing a file's type from its contents instead of trusting its declared `Content-Type`. That closes a trick where attackers got a browser to run a file as a script when the server meant it as plain data.
- **`Referrer-Policy: strict-origin-when-cross-origin`** limits how much of your URLs, including possibly sensitive query parameters, leaks to other sites through the referrer header.

None of these need application changes, and together they shut down whole categories of attack that careful code alone never fully covers.

## A real way this goes wrong

Someone sets HSTS on a staging domain that only works over HTTP. Browsers remember it, and developers can no longer load staging at all. Elsewhere, `X-Frame-Options` and CSP `frame-ancestors` contradict each other. And the headers are only set on the homepage, not on the rest of the site.

The mistake is copy-pasting headers without a rollout plan. Use HSTS preload only when HTTPS is guaranteed, test framing behaviour, and apply headers across the whole site.

## What headers can't do

Headers won't stop SQL injection. Don't HSTS-preload a domain that still hosts HTTP-only apps. Treat headers as extra layers on top of secure code, not as your app's whole security model.
