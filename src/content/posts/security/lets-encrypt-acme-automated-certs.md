---
title: "Let's Encrypt and ACME: Automated Certificates as a Protocol, Not a Cron Hack"
slug: "lets-encrypt-acme-automated-certs"
description: "RFC 8555: account keys, HTTP-01 and DNS-01 challenges, short-lived certs, and the operational habits that keep renewals from becoming outages."
publishedAt: "2026-08-24"
category: "Security"
tags:
  - Security
  - TLS
  - ACME
  - Let's Encrypt
sources:
  - title: "RFC 8555: Automatic Certificate Management Environment (ACME)"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc8555"
  - title: "Let's Encrypt documentation"
    publisher: "ISRG"
    url: "https://letsencrypt.org/docs/"
---

Let's Encrypt didn't win because it's a cheaper certificate authority. It won because **ACME** (RFC 8555) turned getting a certificate into something machines do: prove you control a domain name, get a certificate, and repeat before it expires.

The 90-day lifetime, and the industry's move to even shorter ones, is deliberate. Humans forget to renew; scripts shouldn't.

## Your account key is your identity

You register an ACME account with a key pair, and every certificate request is signed with that key.

- Losing it, without recovery contacts registered, is annoying.
- Leaking it lets someone request certificates for names you can still validate.

Store account keys like any other credential.

Rate limits apply per account and per domain name. A retry loop that hammers the CA after a failure is a great way to get locked out in the middle of an incident.

## Three ways to prove you control a name

- **HTTP-01:** you put a token at `/.well-known/acme-challenge/` on port 80, and the CA fetches it. It breaks if your load balancer doesn't forward `/.well-known`, or forces HTTPS without serving the challenge.
- **DNS-01:** you add a TXT record at `_acme-challenge.example.com`. It works for wildcard certificates, but needs API access to your DNS, which is itself a very valuable credential.
- **TLS-ALPN-01:** for servers that can answer a special protocol name on port 443.

```text
newOrder → challenges pending → client satisfies HTTP-01 or DNS-01
CA validates → finalize CSR → download cert
```

## Automation is the security control

Pick a tool, such as certbot, lego, Caddy's built-in ACME, or cert-manager on Kubernetes, and **alert on days until expiry**.

A renewed certificate is useless until the process serving TLS actually loads it. Nginx needs a reload; some stacks need a full restart. On Kubernetes, a `Certificate` resource that never gets mounted into the ingress leaves a perfectly valid secret sitting next to an expired listener.

A few rules:

- Don't commit certificates to Git.
- Don't pin a single leaf certificate in mobile apps. Pin the CA, or use your own private PKI.
- Use Let's Encrypt's **staging** environment in CI, so tests don't burn your production rate limits.

**CAA** DNS records restrict which CAs may issue certificates for your domain. If you set CAA and forget to include Let's Encrypt, issuance fails. That's good, if it's what you meant.

## Many names, many environments

A certificate covering 50 names (SANs) means a mistake affects 50 sites. Split certificates by environment, and prefer names you can prove automatically.

Internal names that aren't in public DNS are a problem: DNS-01 on a private zone the CA can't see won't work. For those, Let's Encrypt is the wrong CA. Use public DNS, or a private CA that also speaks ACME, such as Smallstep.

Read RFC 8555's challenge types, then trace one renewal through your logs, from the order to the reload. If renewal really depends on "the person who knows the DNS portal", you don't have ACME. You have a calendar reminder with extra steps.
