---
title: "CDN Signed Cookies and Signed URLs: Delegating Access Without Opening the Bucket"
slug: "cloud-cdn-signed-cookies-and-urls"
description: "CloudFront, Cloud CDN, and Azure Front Door style signatures: expiry, prefix scope, and the leak that is a URL in a log file."
publishedAt: "2026-09-15"
category: "Cloud"
tags:
  - Cloud
  - CDN
  - Security
  - Authorization
sources:
  - title: "Serving private content with signed URLs and signed cookies"
    publisher: "Amazon CloudFront"
    url: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html"
  - title: "Signed URLs and cookies"
    publisher: "Google Cloud CDN"
    url: "https://cloud.google.com/cdn/docs/using-signed-urls"
---

A public CDN origin is basically a storage bucket with the rule "anyone with the URL can read this". For private videos, software downloads or files that belong to one customer, you want the CDN **edge** (the server near the user) to check permission itself. Otherwise your app has to pass gigabytes of data through its own servers.

There are two ways to do this:

- **Signed URLs** put a signature in the URL's query string.
- **Signed cookies** put the signature in a `Cookie`, so every request under a path can reuse one grant, like a login.

Both use an HMAC (a keyed hash) or something similar, calculated over the expiry time, the path and sometimes the user's IP address. Your origin can stay locked so that only the CDN can reach it.

## URLs or cookies?

- **A signed URL** is easy to share. That's great for a download link, and a problem for a course module made of many files.
- **A signed cookie** can cover a whole path like `/lessons/123/*`, so a video player can fetch every segment without each one being signed separately.

Cookies need HTTPS, the right `Domain` and `Path` settings, and a CDN that forwards them under the right names. Embedded players on other sites, and some mobile web views, make cookies harder to use than URLs.

```text
HMAC(key, "resource + expiry + optional IP") → URL or Set-Cookie
edge verifies, then fetches origin (OAC / origin allowlist)
```

**Expiry is your main control.** Use around five minutes for a one-off download, and hours for a lecture that users might pause.

A few more rules:

- If the clocks on your signing server and the CDN edge disagree, valid users get rejected.
- Always sign on the server. Never send the signing key to the browser.
- Rotate keys. CloudFront key pairs and GCP signed-URL keys both support rotation. Use two keys at once during a rollover.

## Scope, policies and leaks

- **Scope it tightly.** A policy that signs `*` is a pass to the whole distribution. Limit it to the file or path prefix.
- **IP restrictions hurt.** CloudFront custom policies can limit access to one source IP, but users behind NAT, and especially carrier-grade NAT, will suffer.
- **Logs leak URLs.** Access logs and `Referer` headers record signed URLs. Treat logs as sensitive, or strip query strings from them.
- **Sharing leaks URLs.** Slack and email are where signed URLs go to become public.

**Hotlinking:** a signed URL in an `<img>` on a forum keeps working until it expires. A short expiry plus cache-control headers is a trade-off between getting CDN cache hits and having leftover URLs that still work.

## The origin must not be a back door

If the S3 bucket is *also* public, the signatures are just decoration. Use origin access control (OAC), GCS origin authentication or a firewall, so that only the CDN can fetch from the origin. And your app should create signatures only *after* checking the user's own session.

## Getting started

Read your CDN's chapter on private content for the exact string it signs. One extra slash in the path breaks the HMAC, and produces a support ticket that looks like a CDN outage.

Signed access is cryptography plus careful logging. Get either one wrong and you have a public bucket with extra steps.
