---
title: "SBOMs and in-toto: Attesting How Software Was Built, Not Just What It Contains"
slug: "sbom-in-toto-supply-chain-attestations"
description: "SPDX/CycloneDX name ingredients; in-toto layouts name who ran which step. Together they are stronger than a lockfile screenshot."
publishedAt: "2026-08-29"
category: "Security"
tags:
  - Security
  - Supply Chain
  - SBOM
  - in-toto
sources:
  - title: "in-toto: Providing farm-to-table guarantees for bits and bytes"
    author: "Santiago Torres-Arias, Hammad Afzali, Trishank Karthik Kuppusamy, Reza Curtmola, Justin Cappos"
    publisher: "USENIX Security 2019"
    url: "https://www.usenix.org/conference/usenixsecurity19/presentation/torres-arias"
  - title: "SPDX Specification"
    publisher: "ISO/IEC 5962"
    url: "https://spdx.dev/"
---

An **SBOM** (software bill of materials) lists the packages in a piece of software, with their versions and often their licences, usually as SPDX or CycloneDX JSON that a scanner can compare against vulnerability feeds. It answers "what's in this artefact?".

It doesn't prove **who built it**, from which commit, after which tests, or that nobody slipped an extra unsigned file in halfway through.

**in-toto** (Torres-Arias and others, USENIX Security 2019) is a framework for proving that second part. The project owner signs a **layout**, a recipe that names:

- each step of the build;
- what goes into and comes out of each step;
- whose keys are allowed to sign each step's record, called its **link** metadata.

SLSA provenance is a related, widely used attestation format built on the in-toto model. This article is about that model, and about not mistaking an SBOM for the whole supply chain story.

## SBOMs are necessary, and easy to fake

Generate your CycloneDX SBOM **at build time** from the actual resolved dependencies (npm, Maven, Go modules), not from a wiki page. Sign or attest it **together with** the artefact, for example with `cosign attest` and Sigstore.

A scanner that downloads some `sbom.json` attached to a ticket is theatre. And an SBOM goes stale the moment someone `docker cp`s a binary into an image after it was scanned.

```text
layout (signed by owner): clone → build → test → package
each step: link file (signed by worker key) with materials/products hashes
final verification: links match layout, hashes chain
```

## in-toto's layout versus "we use GitHub"

in-toto verification fails if:

- a step was skipped;
- one step's outputs don't match the next step's inputs; or
- an unexpected key signed the build.

That's much stronger than "the Actions log looks green". The cost is managing keys for the workers that run each step (your CI runners), and writing a layout that matches what really happens. If your layout allows a step called "test" that CI is able to skip, verification will happily approve a skipped test. The layout can only check what you modelled.

in-toto doesn't replace **reproducible builds**, either. If your build isn't deterministic, the output hashes recorded in the links won't match when someone else rebuilds to verify. Pair it with pinned versions, locked dependencies and, where possible, reproducible build flags.

## Using both without a research team

1. Produce an SBOM for every release, and block deploys on critical CVEs found in it.
2. Attach SLSA/in-toto provenance that names the exact builder, for example `github.com/org/repo/.github/workflows/release.yml@sha`.
3. Have admission control in Kubernetes (a policy engine, or a Sigstore policy) **require** that attestation, not just the presence of a scanner badge.

Two cautions. Licence SBOMs and security SBOMs overlap, but they aren't the same thing. And in-toto won't catch a compromised compiler that still produces consistent hashes; you're still trusting the builder within its scope.

The paper describes this with a farm-to-table metaphor that's worth reading. Then pick one artefact in your registry and ask: can a **machine** check both its SBOM and who built it? If only humans can, you have documentation, not attestation.
