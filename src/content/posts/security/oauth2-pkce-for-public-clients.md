---
title: "OAuth 2.0 PKCE for Public Clients: The Code Verifier Is the Secret"
slug: "oauth2-pkce-for-public-clients"
description: "RFC 7636: why native and SPA clients must use authorization code plus PKCE, and how a stolen redirect code becomes useless without the verifier."
publishedAt: "2026-08-20"
category: "Security"
tags:
  - Security
  - OAuth
  - PKCE
  - Authentication
sources:
  - title: "RFC 7636: Proof Key for Code Exchange by OAuth Public Clients"
    author: "N. Sakimura, J. Bradley, N. Agarwal"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc7636"
  - title: "OAuth 2.0 for Browser-Based Apps"
    publisher: "IETF OAuth Working Group"
    url: "https://datatracker.ietf.org/doc/html/draft-ietf-oauth-browser-based-apps"
---

A **public client** is an app that can't keep a secret. Anything inside a mobile app or a JavaScript bundle can be pulled out by anyone who downloads it.

The old workaround, the **implicit flow**, sent access tokens back in the URL fragment and hoped nothing would intercept them. **PKCE** (Proof Key for Code Exchange, RFC 7636, pronounced "pixie") is the fix. It keeps the safer **authorisation code** flow, where tokens come from a server-to-server style `POST`, and adds a one-off secret the app creates in memory for each login: the `code_verifier`.

```flow
{
 "title": "Login with PKCE",
 "nodes": {
  "app": "📱 Mobile app@0,50",
  "auth": "🔑 Auth server@50,12",
  "api": "🖥️ API@50,88",
  "thief": "🦹 Intercepting app@100,50"
 },
 "steps": [
  {
   "t": "Make a secret",
   "s": "The app makes a random **code verifier** and keeps it. It sends only its hash, the **challenge**, when starting login.",
   "go": [
    [
     "app>auth: login, challenge=hash(v)"
    ]
   ]
  },
  {
   "t": "User logs in",
   "s": "The user signs in at the auth server, which sends back a one-time **code** via redirect.",
   "go": [
    [
     "auth>app: code"
    ]
   ]
  },
  {
   "t": "A stolen code is useless",
   "tag": "problem",
   "s": "If another app grabs the code, it can't swap it for tokens because it doesn't have the verifier.",
   "go": [
    [
     "auth>thief!: code stolen"
    ],
    [
     "thief>auth!: no verifier"
    ]
   ]
  },
  {
   "t": "Swap code + verifier",
   "tag": "fix",
   "s": "The real app sends the code with the original verifier. The server hashes it, matches the challenge, and issues tokens.",
   "go": [
    [
     "app>auth: code + verifier"
    ],
    [
     "auth>app: access token"
    ]
   ]
  },
  {
   "t": "Call the API",
   "tag": "result",
   "s": "The app calls the API with the access token.",
   "go": [
    [
     "app>api: Bearer token"
    ],
    [
     "api>app: 200"
    ]
   ],
   "k": "PKCE ties the code to the app that started the login."
  }
 ]
}
```

## Send the challenge first, the verifier later

Here's how it works:

1. Before sending the user to the login server, the app creates a long random `code_verifier` and keeps it in memory.
2. It hashes that with SHA-256 to get a `code_challenge`, and sends only the challenge with the `/authorize` request.
3. The login server remembers the challenge alongside the one-time **code** it will hand back.
4. To swap the code for tokens, the app must send the original verifier. The server hashes it and checks it matches.

Suppose an attacker steals the code from the redirect, say from `myapp://callback?code=…` or a localhost redirect. They can't use it, because they don't have the verifier, which never left the real app's memory.

```text
verifier = random(32+ bytes)
challenge = BASE64URL(SHA256(verifier))
/authorize?response_type=code&code_challenge=...&code_challenge_method=S256
/token { code, code_verifier }
```

Login servers should **require** PKCE for public clients, and reject `code_challenge_method=plain` except for old legacy apps. Server-side apps that can keep a secret (**confidential clients**) should use PKCE too. It ties the code to the browser session that started the login, and together with the current OAuth security best practices it blocks some code-injection and mix-up attacks.

## Redirect URIs still matter

PKCE doesn't fix an **open redirect**. If the `redirect_uri` can be pointed at an attacker's page, the attacker gets the code. The usual way codes leak is through a hijacked URI scheme.

So:

- Register **exact** redirect URIs.
- On mobile, use claimed HTTPS links (Android App Links, iOS Universal Links) instead of custom schemes where you can.
- In single-page apps, follow the current guidance for browser-based apps. If you can, a small backend-for-frontend, or a worker that holds the tokens, beats storing access tokens in `localStorage`.

Some don'ts: don't mix PKCE with the implicit flow (`response_type=token`), don't send the verifier in the authorise request, and don't reuse a verifier across logins.

## Refresh tokens are a separate problem

If you give refresh tokens to single-page or mobile apps, they need extra protection: rotation on every use, token family ids, or binding them to the client with DPoP or mutual TLS where possible. PKCE protects the **code**. It does nothing to make a stolen refresh token safe, so treat token storage as its own design question.

If your library still defaults to the implicit flow "because it's a single-page app", upgrade it. RFC 7636 dates from 2015; skipping PKCE is a known-bad pattern now, not a style choice.

Read RFC 7636's description of the attack, where an intercepted code gets redeemed. Then open your browser's network panel during login and check two things: the authorise URL includes `code_challenge`, and the token request includes `code_verifier`. That's the whole control.
