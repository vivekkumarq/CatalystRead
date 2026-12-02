---
title: "Kerberos: The Trusted Third Party You Already Depend On"
slug: "kerberos-trusted-third-party-auth"
description: "AS, TGS, tickets, and clocks: how Kerberos avoids sending passwords to every service, and why skew and SPNs still page AD admins."
publishedAt: "2026-08-19"
category: "Security"
tags:
  - Security
  - Authentication
  - Kerberos
  - Identity
sources:
  - title: "RFC 4120: The Kerberos Network Authentication Service (V5)"
    publisher: "IETF"
    url: "https://www.rfc-editor.org/rfc/rfc4120"
  - title: "Kerberos: An Authentication Service for Open Network Systems"
    author: "Jennifer G. Steiner, Clifford Neuman, Jeffrey I. Schiller"
    publisher: "USENIX Winter 1988"
    url: "https://web.mit.edu/kerberos/www/papers.html"
---

**Kerberos** is a login system built around a **trusted third party**. Clients and services don't share secrets with each other; each shares one with a central **Key Distribution Center** (KDC).

You prove who you are once, to the KDC's Authentication Service, and get a **Ticket-Granting Ticket** (TGT). Then, whenever you need a particular service, you show that TGT to the Ticket-Granting Service and get a ticket just for that service. Your password, or key, is never sent to the file server or app you're using.

It's a bit like a festival wristband. You show your ID once at the gate, get a wristband, and then each ride just checks the wristband.

Active Directory domain logins, many Hadoop clusters, and a surprising number of internal HTTP setups using SPNEGO are all Kerberos underneath.

## Tickets are sealed passes

A ticket is encrypted with the **service's** own key. The client can't read it; it can only hand it over.

Along with the ticket, the client sends an **authenticator**: a timestamp encrypted with a shared session key. That proves the person presenting the ticket is live and really holds the session key. Services keep a **replay cache**, because otherwise a captured authenticator could be reused until the ticket expired.

```text
client → AS  (preauth, get TGT)
client → TGS (present TGT, get service ticket for HTTP/app.example.com)
client → app (SPNEGO / GSSAPI, present service ticket)
```

**Service principal names** (SPNs) tie a ticket to one specific service identity. A mismatched SPN, such as `HTTP/host` versus `HTTP/cname`, is the classic "can't log in to this URL" ticket.

The **keytab** file on each server, which holds the service's key, must match what the KDC has. Change a computer account's password without updating its keytab, and you get cryptic checksum failures rather than a friendly 401.

## Clocks are part of the security

Authenticators carry a timestamp, and the default allowed clock difference is often five minutes. A VM whose clock drifts can't get tickets at all. If you "fix" that by loosening the allowed skew, you widen the window for replay attacks. Some Kerberos incidents that look like DNS problems are really clock problems, so check clocks before you rebuild keytabs.

The KDC itself is a very high-value target. If the special `krbtgt` key is stolen, an attacker can forge any TGT, the famous **golden ticket** in Active Directory. Protect KDC backups and rotate `krbtgt`.

Features like **constrained delegation** and **protocol transition** exist because real apps sometimes need to call a second service on the user's behalf. They're useful, but misconfigured they widen the damage an attacker can do.

## When Kerberos is the wrong tool

For public internet users, mobile apps and third-party SaaS, use OAuth and OIDC instead. Kerberos wants a realm, machines joined to it (or carefully managed keytabs), and a network that can reach the KDC, or a read-only domain controller. Over the open internet, tickets and port 88 traffic through NATs are painful. Kerberos on a load-balanced HTTP farm needs consistent SPNs and often attention to channel binding.

If you're designing new internal service-to-service authentication today, mutual TLS or workload identity may be simpler than setting up a whole realm. But if you already run Active Directory, use Kerberos rather than inventing a bearer token that never expires and ends up pasted into wikis.

Read the message flows in RFC 4120 once. Then map them onto `kinit`, `kvno` and your reverse proxy's SPNEGO module. The trusted third party is only as trustworthy as the KDC, and your clocks.
