---
title: "Software Supply Chain Security Basics"
slug: "software-supply-chain-security-basics"
description: "Your application's attack surface includes every package your dependencies depend on, here's what to actually check before trusting a build."
publishedAt: "2025-01-23"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Supply Chain
  - DevOps
  - Dependency Management
---

A handful of `import` statements in a modern app can pull in hundreds, sometimes thousands, of indirect dependencies. Every one of those packages runs with the same permissions as your own code, at build time or at runtime. Nothing separates "code I wrote" from "code a stranger published to a registry". **Supply chain security** is the practice of not trusting that automatically.

## What you're really trusting

Adding a dependency doesn't just mean trusting its author's intentions. You're trusting their account security, their build pipeline, and everyone who can publish new versions, including people added years after the package earned your trust.

A well-known pattern: a small, widely used utility gets a new maintainer after the original author abandons it. Then a malicious update slips into a minor version bump that most projects accept automatically.

That's why pinning matters more than you'd expect. A range like `^1.2.0` in `package.json` allows any 1.x release to install without review, including one published an hour ago from an account that was just hacked. A committed lockfile turns "whatever the registry is serving right now" into "the exact versions I checked". An attack then needs a deliberate version bump that shows up in a diff, instead of slipping in silently.

```bash
# Installs exactly what's in the lockfile — no surprise upgrades
npm ci

# Regenerates the lockfile and can silently widen version ranges
npm install
```

## Checks worth running

**Vulnerability scanning**, with `npm audit`, `pip-audit`, Dependabot or similar, catches known CVEs in packages you already use. That's useful but reactive: it tells you about a problem after it's been made public.

Add a check **before** a new dependency goes in. Has it been maintained for more than a few months? Do a reasonable number of other projects depend on it? Has its maintainer recently changed in a way you can't explain?

**Build provenance** matters for anything security-sensitive. Some packages publish signed releases or attestations, increasingly through Sigstore or npm's provenance statements. These let you confirm the package you're installing was really built from the source code you can see on GitHub, not from some separate build an attacker controls.

**Postinstall scripts** deserve special attention. They run arbitrary code the moment a package installs, before any of your own code runs. A package that doesn't need to compile native code but still ships a postinstall script is worth a second look. That's a common way credential-stealing malware spreads through typo-squatted (lookalike-named) or hijacked packages.

## Where to focus

Nobody can review a thousand indirect dependencies by hand, so the goal isn't to check everything. It's to focus where it matters:

- **Dependencies you chose directly** deserve more attention than ones you inherited.
- **Anything that runs in your build or CI pipeline** deserves more than code that only runs in a sandboxed test. CI credentials are often the most valuable target in the whole system.
- **Anything with access to secrets, payments or user data** should be pinned, scanned and revisited on a schedule, not installed once and forgotten.

## A worked example

- Lockfiles are committed.
- `npm audit` or `osv-scanner` runs in CI, with a process for triaging what it finds.
- Builds run in CI using OIDC credentials, produce signed artefacts, and attach an SBOM.
- Dependabot updates are reviewed by a person.
- GitHub Actions are pinned by commit SHA, not by tag.
- There's a firm rule: no `curl | sudo bash` in Dockerfiles.

When a maintainer gets compromised, the SBOM tells you within minutes whether you use the affected package.

## Common mistakes

- Ignoring 400 low-severity CVEs forever, or blocking the whole company on all of them.
- Pinning nothing.
- Trusting a tag, which can be moved to point at different code.
- Build scripts that download unsigned binaries.
- Developers holding production publishing keys.
- SBOMs that are generated and never used.
- Thinking "we use a compiled language" counts as a supply chain plan.
- CI building from a mutable `latest` tag, so a compromised base image ships.
- Signing artefacts after upload, with a key kept on a laptop.

For the last two: pin images by digest, build in a trusted builder, sign there, and verify at deploy time.

## Where this doesn't apply, or isn't enough

A weekend toy project that nobody else installs doesn't need all this. Supply chain tooling won't fix SQL injection in your own code. Don't buy a platform before you've even pinned your Actions. If you vendor every dependency and never update, you've swapped CVEs for rot; that can be a valid choice, but be honest about it. Internal scripts that run in production still need a lockfile. And none of it helps if production still runs on a shared SSH key. Start with pinning and a private registry policy, and don't generate attestations you never check.
