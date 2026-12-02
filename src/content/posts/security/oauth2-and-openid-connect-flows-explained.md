---
title: "OAuth 2.0 and OpenID Connect: Flows Explained for App Developers"
slug: "oauth2-and-openid-connect-flows-explained"
description: "A practical guide to OAuth 2.0 and OpenID Connect flows for application developers, covering authorization code with PKCE and why implicit flow is obsolete."
publishedAt: "2025-08-20"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Authentication
  - Web Development
  - Backend Engineering
---

OAuth 2.0 and OpenID Connect get mixed up all the time, which causes real confusion about what an integration actually gives you.

- **OAuth 2.0** is about **authorisation**. It lets an app access things on a user's behalf without ever seeing their password, the way "Allow this app to read your Google Calendar" works.
- **OpenID Connect** (OIDC) is a thin layer on top that adds **authentication**: proving who the user is, through a standard **ID token**. It's what powers "Sign in with Google".

If your app only needs to know who logged in, you want OIDC. If it also needs to call an API on the user's behalf, you're using OAuth's access tokens as well.

## The authorisation code flow: the default for good reason

The **authorisation code flow** is the right choice for nearly every kind of app today, including single-page apps, thanks to the PKCE extension. Roughly:

1. Your app sends the user to the identity provider.
2. The user logs in there.
3. The provider sends them back with a short-lived **code**.
4. Your app swaps that code for tokens in a background request the browser never sees.

The key property: the access token and ID token never pass through the browser's address bar or history. Only the one-time code does, and that code is useless without the matching PKCE verifier.

**PKCE** (Proof Key for Code Exchange) adds a secret the app creates just before the redirect, then proves it holds during the swap. That closes the old gap where a malicious app could intercept someone else's code and redeem it.

```
1. App generates code_verifier, derives code_challenge from it
2. App redirects user to /authorize with code_challenge
3. User authenticates; provider redirects back with a short-lived code
4. App exchanges code + code_verifier for tokens (back-channel, HTTPS)
5. Provider validates the verifier matches the original challenge
```

## Why the implicit flow is retired

The **implicit flow** returned access tokens straight in the redirect URL, skipping the code swap. That left tokens visible in browser history, in the logs of any proxy along the way, and in referrer headers, and there was no way to tie a token to the app that asked for it.

Current guidance, RFC 9700 (the OAuth 2.0 Security Best Current Practice), recommends against the implicit flow for new apps. If you maintain an app that still uses it, moving to the authorisation code flow with PKCE is worth prioritising.

## Client credentials and refresh tokens

For **machine-to-machine** calls, where there's no user, you use the **client credentials** flow. The app logs in with its own client id and secret and gets an access token for itself. This only belongs on servers that can keep a secret, never in a mobile app or a single-page app, where the secret could be pulled out of the code.

**Refresh tokens** let an app get new access tokens without asking the user to log in again. Treat them as seriously as passwords:

- Store them on the server where possible.
- Rotate them on every use: issue a new one and cancel the old.
- Give them a firm maximum lifetime, so a leaked one doesn't grant access forever.

## Checking what comes back

An **access token** is for calling an API. Treat it as an opaque string unless you control that API and know its format.

An **ID token** proves who the user is, and you must check it properly before trusting anything in it:

- Verify the signature against the provider's published keys.
- Check that the issuer and audience match your app.
- Make sure it hasn't expired.

Skipping signature verification, and simply trusting a decoded token's contents, is one of the most common and most serious mistakes in OIDC integrations. Anyone who can build a token of the right shape could then log in as any user.

## A real way this goes wrong

A single-page app still uses the implicit flow in 2026, and tokens in the URL fragment leak through referrers. A mobile app uses PKCE wrongly, with the same verifier every time. Another app leaves out the `state` and `nonce` parameters, which opens the door to login CSRF and mix-up attacks.

The fix in every case is the modern flow: authorisation code plus PKCE, exact redirect URIs, and checking `state` and `nonce`.

## When it's the wrong tool

If you just need a password login for a ten-person admin panel, OAuth is overkill. If machines need to call your API, simple API keys or client credentials fit better than OIDC. And don't invent your own flow. Use the standard one that matches your kind of client: one that can keep a secret, or one that can't.
