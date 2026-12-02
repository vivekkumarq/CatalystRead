---
title: "Dependency Risk: Lockfiles, Audits, and SBOMs"
slug: "dependency-risk-lockfiles-audits-and-sboms"
description: "How lockfiles, dependency audits, and software bills of materials work together to manage the risk of running someone else's code in production."
publishedAt: "2026-04-22"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Software Supply Chain
  - DevOps
  - Application Security
---

Count the transitive dependencies, the packages your packages pull in, and a modern app easily uses hundreds or thousands of packages. Almost none were written or reviewed by anyone at your company, yet every one runs with roughly the same trust as your own code.

At any real scale, managing that risk isn't optional. The only question is which controls you put in place ahead of time, and which you discover you needed after an incident.

## Lockfiles come first

A **lockfile** records the exact version of every dependency, direct and transitive, usually with a content hash. A build today then installs exactly the same code as a build six months from now, whatever has been published since.

Without one, a version range like `^2.3.0` can quietly resolve to a newer version between builds. The code you tested isn't necessarily the code you ship.

That matters for security because it blocks a whole class of supply chain attack. If a compromised or malicious version gets published, anyone building without a pinned lockfile picks it up automatically.

So commit your lockfile, and actually look at lockfile changes in pull requests. A diff that bumps some unrelated transitive dependency by several major versions deserves a second look before merging.

## Audits catch known problems, not unknown ones

Audit tools compare your dependency tree against databases of publicly disclosed vulnerabilities and flag matches.

```bash
npm audit --audit-level=high
pip-audit
```

They're necessary, but limited in an important way: they only know about vulnerabilities that have already been disclosed and catalogued. A package with a hidden flaw, or one that's quietly abandoned and piling up risk, won't show up.

Run audits in CI, so a newly disclosed problem in something you already use fails the build instead of waiting for someone to run the command by hand. And have a real process for dealing with the results. A pile of audit warnings nobody reads protects you exactly as much as no audit at all.

## SBOMs: knowing what you actually run

A **software bill of materials** (SBOM) is a structured list of every component in a build, with versions and often licences, in a standard format like SPDX or CycloneDX.

Its value shows the moment a new vulnerability is announced in a widely used library. Instead of grepping through every service's dependencies by hand to see if you're affected, you query your SBOM inventory and get an answer in minutes. During an actively exploited zero-day, that speed is the whole incident: the gap between "we don't know if we're affected" and "confirmed and patched".

Generating SBOMs is mostly automatic as part of the build, and several package ecosystems can now produce one directly from the lockfile.

## Habits beyond the tools

- **Keep your dependency list small on purpose.** For something trivial, copying a small utility function can be better than adding a package with its own deep tree of dependencies.
- **Treat build tooling and CI scripts as dependencies too.** Pin and review them with the same care, because a compromised build step can inject malicious code without touching your app's source.
- **Check a package's health before adopting it:** last release date, open security issues, how many maintainers. Don't only react after something goes wrong.

The cheapest supply chain risk is the one you never added.

## A real way this goes wrong

`npm audit` is ignored, except to run it with `--force`. The lockfile isn't committed, so CI and laptops install different versions. An SBOM is generated but never checked at deploy time. A loose version range pulls in a malicious transitive release.

The underlying mistake is producing artefacts without a policy behind them. Commit lockfiles, pin versions, review serious advisories in context, and block deploys that don't match the SBOM you signed.

## When this is just theatre

Running audits while your Dockerfile still does `curl | bash` is theatre. An SBOM nobody ever queries is paperwork. Don't freeze all upgrades forever, either. Use lockfiles and SBOMs when you're actually willing to refuse code you didn't approve.
