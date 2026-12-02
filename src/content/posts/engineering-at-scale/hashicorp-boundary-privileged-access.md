---
title: "Boundary: Privileged Access Without a Bastion Full of Standing Keys"
slug: "hashicorp-boundary-privileged-access"
description: "How HashiCorp Boundary brokers sessions to infrastructure so engineers get just-in-time access instead of a shared SSH key on a jump box."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "HashiCorp"
tags:
  - Engineering at Scale
  - HashiCorp
  - Security
  - Access Control
sources:
  - title: "Boundary Architecture"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/boundary/docs/concepts/security/architecture"
  - title: "Privileged Access Management with Boundary"
    publisher: "HashiCorp"
    url: "https://www.hashicorp.com/blog"
---

The classic design for privileged access is:

- a **bastion host** (a "jump box"),
- a **shared SSH key** in a password manager,
- a security questionnaire asking whether you rotate it.

The bastion becomes a **hotel for credentials**:

- Everyone who ever needed production has a way in.
- Network policies treat the jump box as trusted.
- Session logs, if they exist at all, are shell history on a box attackers would love to own.

**HashiCorp Boundary** was built as a **broker**, not a hotel.

1. Users **authenticate** to a control plane.
2. They get **authorization** for a specific **target**.
3. **Workers** stitch together a **session**, without the user's laptop ever holding the target's long-lived key.

## Controllers, workers, targets

Boundary splits **control** from **data**.

- **Controllers** store identity, grants and catalogues of targets. They're the **policy brain**.
- **Workers** are the points that can actually reach private networks.

A user doesn't need a VPN full of routes into every VPC, if a worker already lives there.

**The session is the unit.** It starts, it's recorded (or not) according to policy, and it ends.

**Credentials can be injected** from **Vault**, for the duration of the session only, instead of being copied into the engineer's SSH agent.

That maps neatly onto the identity story Vault already tells:

- A human is an **OIDC subject**, not an SSH user cloned onto fifty boxes.
- **Host catalogues** can come from cloud APIs, so the list of targets isn't a wiki of IP addresses.

The alternative (updating a bastion's `authorized_keys` every time someone joins or leaves) is exactly why jump boxes rot.

## Just-in-time beats standing privilege

**Standing access** is convenient, until it's the centre of a breach story.

Boundary's useful default is that **access is a request**:

- **time-bounded**,
- **role-scoped**,
- **revoked** by deleting a grant, not by hunting down keys.

**Protocol-aware proxies** for SSH, RDP and database protocols exist because "open a TCP tunnel and hope" is how you accidentally expose Redis on the same path as the app.

**It's also a dose of honesty.** Boundary is also a reaction to service-mesh and zero-trust marketing. Most companies still have:

- break-glass SSH,
- contractors,
- a data store that isn't on the mesh.

A privileged-access layer that speaks those protocols is more honest than a slide that says "no SSH".

## How brokers that replace bastions go wrong

**A wide-open worker.** A worker that's a wide-open network path, with weak controller authentication, is just a bastion with extra YAML.

**Long-lived injected credentials.** Static credentials are injected from Vault once, then left in the session for days, because the maximum TTL was set to "please stop paging me".

The fix:

- **short sessions**,
- **workers in each isolation domain**,
- **controllers not reachable from the public internet** without SSO.

**Recordings capture secrets.** If session recording is on, you're now storing any secrets that appeared on screen. Treat recordings as **sensitive data**, with retention and access control, not a debug tape in an open bucket.

**Turning recording off.** If recording is off, you can't answer "who dropped that table?" Decide per target.

**Stale target addresses.** If catalogues are static, DNS and address drift will start sessions on the **wrong host**. Automate host discovery, or you'll rebuild the wiki.

**One worker for every environment.** Don't share one worker between PCI and toy environments because it was cheaper. The broker inherits every network it can route to.

**An untested deny path.** Test the **deny** path. A user who shouldn't reach production should fail **before** a TCP handshake. Not after a successful SSH login as a shared `ubuntu` account that Boundary merely forwarded.

## What to take away

- Broker sessions through an identity-aware control plane, instead of handing out standing SSH keys to humans.
- Put workers inside the networks that hold the targets. Don't haul every private route onto every laptop.
- Inject short-lived credentials for each session, instead of teaching engineers to paste passwords.
- Treat session recordings as a regulated store, or accept that without them you can't reconstruct privileged actions.
