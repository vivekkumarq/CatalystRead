---
title: "JWT Security Pitfalls and Hardening"
slug: "jwt-security-pitfalls-and-hardening"
description: "JSON Web Tokens are easy to misuse in ways that look correct in a demo and fail catastrophically in production. A walkthrough of the common mistakes."
publishedAt: "2024-11-15"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - JWT
  - Authentication
  - Web Security
---

A **JWT** (JSON Web Token) is easy to implement wrongly while everything still appears to work. A token is issued, a token is checked, the login demo succeeds, and none of that tells you whether someone could forge a token.

A JWT is just base64-encoded JSON with a signature attached. Most of the danger comes from treating that signature as decoration rather than the thing holding everything up.

## The algorithm confusion attack

The best-known JWT attack targets libraries that let the token's own `alg` field decide how it gets checked.

Suppose your server expects tokens signed with **RS256**, which uses a private key to sign and a public key to verify. If the library blindly follows whatever algorithm the token claims, an attacker can send a token marked `alg: HS256`, a shared-secret algorithm, and sign it using your server's **public** key as the secret. Public keys are, by definition, public.

```javascript
// Vulnerable: trusts the algorithm from the token itself
jwt.verify(token, publicKey);

// Hardened: pins the expected algorithm explicitly
jwt.verify(token, publicKey, { algorithms: ["RS256"] });
```

Every major JWT library now lets you pin the list of accepted algorithms. Treat that as required configuration, not optional hardening. If your verify call doesn't specify `algorithms`, assume it accepts more than you intend.

## Expiry and revocation

JWTs are **stateless**: the server doesn't look them up anywhere. That's exactly what makes cancelling them awkward. A token issued at login stays valid until its `exp` time, whatever happens to the account. Deactivate a user, change their password or force a logout, and a long-lived JWT issued earlier keeps working until it expires on its own.

The practical fix:

- Keep **access tokens** short-lived: minutes, not days.
- Pair them with a **refresh token** that's checked against a server-side store each time it's used.

That brings back a little state, but only when refreshing. Most requests still get fast stateless checks, and you can still kill a stolen session by cancelling its refresh token.

## Where you store it, and what you put in it

**Where the token lives** matters as much as how it's signed. In `localStorage`, any JavaScript on the page can read it, so a single XSS bug anywhere in your app becomes full session theft. An `httpOnly` cookie can't be read by JavaScript at all, which closes that hole. It does reopen the CSRF question, so pair it with `SameSite` and, where needed, a CSRF token.

**What you put inside** matters too. A JWT is **signed, not encrypted**. Anyone who gets hold of it can decode and read every claim without knowing your secret. So don't treat it as a safe place for a user's email, role or internal ids. Put nothing in it you'd be uncomfortable showing in the browser's dev tools, because that's exactly where it can be seen.

Finally, check the **issuer** (`iss`) and **audience** (`aud`) claims, not just the signature. A token validly signed by your own login provider, but issued for a different app or environment, should still be rejected. Otherwise a staging token can be replayed against production, or a token meant for one internal service can be used on another that trusts the same signing key.

## A real way this goes wrong

A server accepts `alg=none`, meaning no signature at all. Or it accepts `HS256` signed with the public RSA key (the key confusion above). Tokens sit in `localStorage` forever. The `kid` header, which names the key to use, is taken from the attacker and makes the server fetch keys from a URL the attacker chose.

The underlying mistake is a JWT library with insecure defaults. Pin the algorithms and the keys, keep lifetimes short, rotate keys, keep refresh tokens in `httpOnly` cookies, and never let the token choose its own algorithm.

## When a JWT is the wrong choice

For a same-site app that could simply use a normal server session, use the session. Never stuff personal data into a JWT. If you need to be able to revoke access instantly and can't, don't use them. When you have a session store anyway, plain opaque tokens are simpler.
