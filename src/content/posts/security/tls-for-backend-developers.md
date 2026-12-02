---
title: "TLS for Backend Developers"
slug: "tls-for-backend-developers"
description: "Most backend engineers treat TLS as something a load balancer handles, until a service-to-service call or a certificate expiry proves otherwise."
publishedAt: "2025-04-02"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - TLS
  - Networking
  - Backend
---

Most backend engineers treat **TLS**, the encryption behind HTTPS, like the electrical wiring in their house: they trust it works and never look closely, until something breaks at 2 a.m.

That's reasonable for a public HTTPS site whose TLS ends at a load balancer with a managed certificate. It stops being reasonable once you're setting up service-to-service calls, debugging a failed handshake, or deciding whether an internal API can use plain HTTP because "it's inside the VPC anyway".

```flow
{
 "title": "A TLS 1.3 handshake",
 "nodes": {
  "c": "💻 Client@0,50",
  "s": "🖥️ Server@100,50",
  "ca": "🛡️ Certificate authority@50,8"
 },
 "steps": [
  {
   "t": "Hello and a key share",
   "s": "The client says hello, lists what it supports, and sends its half of a key exchange.",
   "go": [
    [
     "c>s: ClientHello + key share"
    ]
   ]
  },
  {
   "t": "Server answers",
   "s": "The server sends its key share and its certificate. Both sides can now compute the same secret.",
   "go": [
    [
     "s>c: ServerHello + certificate"
    ]
   ]
  },
  {
   "t": "Is this really the server?",
   "tag": "idea",
   "s": "The client checks the certificate is for this hostname, not expired, and signed by a CA it trusts.",
   "go": [
    [
     "c>ca: trusted signer?"
    ],
    [
     "ca>c: yes"
    ]
   ]
  },
  {
   "t": "Encrypted from here",
   "tag": "result",
   "s": "One round trip and everything after is encrypted. A wrong hostname or expired cert stops it here with an error, which you should never disable.",
   "go": [
    [
     "c>s: encrypted request"
    ],
    [
     "s>c: encrypted reply"
    ]
   ],
   "k": "Encryption hides the data; the certificate proves who you're talking to."
  }
 ]
}
```

## What the handshake really does

A TLS handshake does two separate jobs, and mixing them up causes a lot of misconfiguration.

1. **It proves the server is who it claims to be.** The client checks that the server's certificate was issued by an authority it trusts and matches the hostname it's connecting to. That's what stops an attacker in the middle from quietly pretending to be your API.
2. **It agrees a shared secret key** that both sides then use to encrypt the actual traffic. Public-key encryption is too slow to use for everything, so it's only used to set this up.

The first job, checking the certificate, is the part that gets switched off during debugging and then forgotten in production. Every HTTP library has an option to skip it, usually called something like `verify=False` or `rejectUnauthorized: false`. It exists because developing locally against a self-signed certificate is common enough to need an escape hatch.

```python
# Never ship this — it defeats the entire point of TLS
requests.get(url, verify=False)

# Point at your internal CA instead of disabling verification
requests.get(url, verify="/etc/ssl/certs/internal-ca.pem")
```

Once that flag ships, the connection is encrypted but not authenticated. Nobody can read the traffic in transit, but your client has no idea whether it's talking to the real server.

## Internal traffic isn't automatically safe

"It's inside the VPC" is a weaker boundary than it sounds. Cloud network isolation protects you from traffic coming from outside. It doesn't protect you from a compromised container, a misconfigured security group, or a malicious dependency running inside your own infrastructure. Plain-HTTP traffic between services is one compromised pod away from being fully readable, including any passwords or tokens in the headers.

**Mutual TLS** (mTLS) goes a step further: the client proves its identity too, not just the server. That's useful in an internal service mesh where every service should prove who it is to every other service. The cost is more operational work, since every service instance needs certificates issued and rotated. That's why teams usually adopt it through a service mesh or sidecar proxy that handles certificates automatically, rather than building it by hand for each service.

## Expired certificates are the real outage

The most common TLS incident isn't broken cryptography. It's a certificate nobody renewed in time, taking down a service that was perfectly secure right up until midnight.

Automate renewal: ACME (as used by Let's Encrypt) for public certificates, and your internal certificate authority's automation for service certificates. That removes the failure entirely instead of relying on a calendar reminder.

Also monitor expiry separately from the renewal automation. Automation fails silently often enough that a separate alert at 30 days and 7 days out has prevented more outages than any amount of cipher tuning. Settings like the minimum TLS version and allowed ciphers matter, but they rarely take a service down. An expired certificate or a disabled verification flag does.

## A real way this goes wrong

TLS ends at the load balancer, and traffic travels as plain HTTP to the app across a shared VPC. Someone adds a debugging sidecar that logs that plain traffic. Elsewhere, a client has `verify=false` because of a corporate proxy. Old TLS 1.0 is still enabled for one vendor.

The underlying mistake is encryption that stops at the load balancer with no policy behind it. If you can't trust the network, use mTLS or a mesh. Never turn off verification in production, and switch off old protocol versions.

## Don't build your own

Don't write custom TLS code; use what your platform provides. And never "encrypt in the app" with a home-made cipher. Tune TLS settings when you own the clients and the cipher choices, and even then, never skip certificate verification.
