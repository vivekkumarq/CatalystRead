---
title: "Vault: Identity-Based Secrets Instead of a Shared Password in Git"
slug: "hashicorp-vault-identity-based-secrets"
description: "How HashiCorp Vault replaced long-lived shared credentials with authenticated identities, dynamic leases, and revocation as a first-class operation."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "HashiCorp"
tags:
  - Engineering at Scale
  - HashiCorp
  - Security
  - Platform Engineering
sources:
  - title: "Vault Concepts: Identity"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/vault/docs/concepts/identity"
  - title: "Dynamic Secrets"
    publisher: "HashiCorp"
    url: "https://developer.hashicorp.com/vault/docs/secrets"
---

The default secrets architecture in a growing company is one of:

- a **wiki page**,
- an **encrypted file** in a repo,
- an **environment variable** copied into every scheduler.

They all share one property:

- The secret is a **static string** that outlives the process that needed it.
- The only identity the database sees is a **username twelve services share**.

When someone leaves, a laptop is stolen, or a log line prints the connection string, **rotation becomes a multi-team incident**.

HashiCorp **Vault**'s bet was that secrets should be **issued to identities, for a lease**, not copied forever.

## Authenticate a workload, then mint what it needs

Vault sits behind **auth methods**:

- tokens,
- AppRole,
- Kubernetes service accounts,
- cloud IAM,
- LDAP.

A successful login is mapped onto **policies**.

The interesting product isn't "encryption as a service", though Vault can do that.

It's that a **database secrets backend** can create a **unique username and password** when an identity asks:

- with a **TTL**,
- revoked when the **lease expires**, or when an operator kills it.

The application never needed a long-lived shared password in the first place. It needed a way to **prove who it was** to a broker that already has admin rights on the target system.

**The identity layer covers humans too.** A break-glass path that still uses a shared root token is how Vault deployments recreate the very problem they were bought to solve.

Entity aliases, groups and identity policies exist so that "this GitHub user" and "this Kubernetes pod" can be reasoned about as **subjects**, not as bags of tokens that leaked into CI logs.

## Leases, renewal, and the shape of failure

**Static key-value secrets** are still there, for third-party API keys you can't mint. The operational contract should still be **identity-gated**:

- Who can read it?
- How is it audited?
- How is it rotated?

**Dynamic secrets** raise the bar.

- If an application **can't renew** a lease, it should **fail in a way operators notice**.
- It must not silently keep using a password Vault has already destroyed.

Agents and sidecars that refresh credentials on a timer exist because processes are bad at this, unless you design it in.

**Unsealing.** **Auto-unseal**, with a cloud KMS or an HSM, is how you avoid a ceremony on every reboot, without putting the master key in the same Git repo you just emptied of passwords.

**Replication** and **performance standbys** exist because a single Vault is a single door in front of every database login.

## How making Vault the front door goes wrong

**Vault in the hot path.** Treating Vault as a slow key-value store **in the hot path**. Every request decrypts a secret at request time.

- Vault becomes your **latency budget**.
- A Vault outage becomes a **product outage**.

The fix: cache leases in the process, and **refresh well before expiry**. Don't call Vault on every SQL connection.

**Immortal tokens.** Orphan tokens, and periodic tokens that never expire, because someone wanted to "just make CI work". You've reintroduced immortal credentials, with extra YAML.

The fix:

- **short TTLs**,
- **renewable leases**,
- an **audit device** you actually read after an incident.

**Root tokens that never die.** Root tokens should be created, used to bootstrap, then **revoked**.

**Over-broad policies.** A policy that says `path "*" { capabilities = ["sudo"] }` is a wiki password with an API.

**Over-privileged dynamic roles.** Dynamic database roles that grant `ALL`, because the app team was in a hurry, will still dump the customer table when the pod is compromised.

Vault limited **who** could get a password. Not **what** the password can do. Pair identity with **least privilege** in the target system.

**Untested revocation.** Test **revocation**. If you can't kill a leaked credential within minutes, you've bought a vault-shaped cache.

## What to take away

- Authenticate workloads with platform identity (IAM, service accounts), instead of copying a shared password into every runtime.
- Prefer short-lived, revocable credentials over static strings, even if a few third-party keys still have to live in a gated key-value path.
- Keep fetching secrets off the per-request hot path. Renew on a timer, and fail loudly when renewal dies.
- Treat root tokens and over-broad policies as incidents waiting for a log scrape, not as bootstrap that never finished.
