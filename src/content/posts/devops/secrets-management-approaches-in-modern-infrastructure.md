---
title: "Secrets Management Approaches in Modern Infrastructure"
slug: "secrets-management-approaches-in-modern-infrastructure"
description: "A comparison of secrets management patterns, from environment variables to dedicated vaults, and how to pick the right one without overengineering a simple app."
publishedAt: "2025-11-24"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - DevOps
  - Security
  - Infrastructure
  - Kubernetes
---

Every team ends up with secrets: database passwords, API keys, TLS certificates. And every team eventually has to decide how a secret gets from a safe store into a running process without landing in Git history, build logs or a container image layer.

The right answer depends a lot on your scale and what you're defending against. Reaching for the heaviest tool by default usually adds operational work without reducing much real risk.

## The baseline: environment variables from a secret store

For most apps, the practical baseline is injecting secrets as environment variables at deploy time, pulled from a managed secret store rather than committed anywhere.

In Kubernetes, that usually means a Secret that's filled in by an external tool, not written by hand:

```yaml
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: payments-db-credentials
spec:
  secretStoreRef:
    name: aws-secrets-manager
    kind: ClusterSecretStore
  target:
    name: payments-db-credentials
  data:
    - secretKey: password
      remoteRef:
        key: prod/payments/db-password
```

The **External Secrets Operator** copies values from AWS Secrets Manager, Vault or similar into a normal Kubernetes Secret. Nobody ever has to type the real value into a manifest or a CI variable. Rotation happens at the source, and the operator picks up the new value on its next sync.

## Why plain Kubernetes Secrets aren't enough by themselves

A plain Kubernetes Secret is only **base64-encoded**, not encrypted, unless the cluster has encryption at rest turned on for etcd. Anyone with permission to `get secrets` in that namespace can read the value in one line:

```bash
kubectl get secret payments-db-credentials -o jsonpath='{.data.password}' | base64 -d
```

That isn't exactly a flaw. Secrets were never meant to be the source of truth, just a way to deliver values. But it's a common mistake to treat them as well protected on their own. Turning on etcd encryption and tightly limiting who can read `secrets` are both necessary, not optional extras.

## Dedicated secret managers for short-lived credentials

Static secrets solve part of the problem. A much bigger improvement comes from **dynamic secrets**: credentials created on demand, with a short lifetime, and cancelled automatically. HashiCorp Vault's database secrets engine is the classic example:

```bash
vault write database/roles/payments-readonly \
  db_name=postgres-prod \
  creation_statements="CREATE ROLE \"{{name}}\" WITH LOGIN PASSWORD '{{password}}' VALID UNTIL '{{expiration}}'; GRANT SELECT ON ALL TABLES IN SCHEMA public TO \"{{name}}\";" \
  default_ttl=1h \
  max_ttl=4h
```

Every service that asks this role for credentials gets its own unique, time-limited database user instead of a shared static password. If a credential leaks into a log, it expires within the hour instead of working forever. That's a fundamentally different level of risk from rotating one shared password by hand every quarter.

## Match the tool to the real risk

A small internal tool with a handful of secrets rarely justifies running Vault, with its own high-availability cluster, unseal process and audit pipeline. A managed secrets manager with IAM-based access covers that case with far less effort.

Vault, or something like it, earns its complexity when you need:

- dynamic credentials;
- fine-grained access policies per team;
- secrets shared across many different platforms (Kubernetes, VMs, CI runners) that one cloud provider's manager doesn't cleanly cover.

Choose based on how bad a leaked credential would be, not on what the most sophisticated team in the industry uses.

## A worked example

- App secrets live in Vault or a cloud secrets manager.
- They're injected as environment variables or a mounted file.
- They're rotated by publishing a new version and doing a rolling restart, or through a refresh API.
- CI uses OIDC to get short-lived cloud credentials, not a static AWS key.
- Kubernetes gets secrets through ExternalSecrets or the CSI driver.
- You audit who read each secret.
- There's a break-glass role, with logging, for emergencies.

## Common mistakes

- Secrets in Git, in images, or in logs.
- Long-lived keys stored in GitHub.
- Everyone has Vault admin.
- Rotation that has never been tested.
- Secrets copied to laptops.
- `stringData` in YAML that gets committed.
- Debug endpoints that print environment variables.
- Two vaults, neither of them the source of truth.
- Secrets in CI variables, copied into Kubernetes by a pipeline that prints `env` into its logs.
- Yearly rotation, so a former contractor's token can still deploy.

The underlying mistake is treating secrets as config files with extra anxiety. Treat them as **leases** that expire.

## When a vault isn't the answer

Encrypting secrets in Git with a passphrase shared in Slack isn't security. A secrets manager can't save keys hard-coded into a client app. Public config should stay config, not secrets. With one VM and one operator, a locked-down file may be fine until you grow. And don't put TLS private keys on the same rotation path as a feature flag without thinking about what happens if it goes wrong. Pick a manager when you can actually rotate and revoke.
