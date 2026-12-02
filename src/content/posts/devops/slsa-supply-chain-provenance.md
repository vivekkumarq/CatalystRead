---
title: "SLSA and Provenance: Making 'Where Did This Binary Come From?' a Build Property"
slug: "slsa-supply-chain-provenance"
description: "What SLSA levels actually require, how provenance attestations fit next to SBOMs, and a realistic path from 'we tag git' to a verifiable builder."
publishedAt: "2026-08-21"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - DevOps
  - Security
  - Supply Chain
  - CI/CD
sources:
  - title: "SLSA: Supply-chain Levels for Software Artifacts"
    publisher: "OpenSSF / slsa.dev"
    url: "https://slsa.dev/"
---

An SBOM lists the ingredients of your software. **Provenance** says **how** those ingredients became the artefact you're about to run: which Git commit, which builder, which parameters.

**SLSA** (Supply-chain Levels for Software Artifacts, pronounced "salsa") is a graduated set of requirements that stops you treating "the SHA of the container" as the whole story.

The same SHA could come from a laptop or from GitHub Actions building `main`. They may or may not be the same bytes. Provenance is how whoever deploys the artefact tells the difference. Think of it as the receipt, while the SBOM is the ingredient list.

## Levels are a ladder, not a trophy

Early SLSA versions numbered levels 1 to 4. The current docs talk about tracks (build and source) with levels inside them. The practical steps are the same either way:

1. **Document the build.** It should be possible to trace an artefact back to its commit.
2. **Use a hosted, isolated builder.** No "and then this person ran a script with some extra environment variables".
3. **Make provenance unforgeable.** The builder signs a statement the producer can't quietly edit afterwards, using Sigstore, a cloud-attested job identity or similar.
4. **At the top end:** two-person review and stronger source control.

If you jump straight to "we need SLSA 3" without lockfiles and a single CI entry point, you'll produce attestations that describe a process you don't actually follow.

## Provenance in the pipeline

After `docker build`, emit an **in-toto/SLSA provenance statement** containing the commit SHA, the builder image's digest and, where you can, the resolved dependencies. Store it next to the image in the registry, using the referrers API or a separate attestation repo.

**Admission controllers** in Kubernetes can then refuse to run pods whose provenance is missing, or whose builder isn't on an allow-list.

```text
git SHA → CI job (OIDC identity) → image digest + signed provenance
cluster: verify signature, verify builder, then run
```

SBOMs and provenance complement each other. An SBOM without provenance is a shopping list with no receipt. Provenance without an SBOM is a receipt that doesn't list allergens. Generate both from the same job.

## What not to fake

- **Don't sign provenance with developers' personal keys.** If the people who sign Git tags with their GPG key can also push any image they like, the builder's identity must be narrower than "any engineer".
- **Don't claim hermetic builds** while `go get` fetches from the public internet at 3 a.m.

SLSA is honest about this: a level is a property of your pipeline, not a badge for your README.

Start simple. Record the commit SHA and image digest in your deploy logs; you may already have half of level 1. Then move signing into the hosted builder. Doing it in that order avoids a year of attestations nobody ever checks.

## A worked example

1. GitHub Actions, using OIDC, builds `image@sha256:abc` and uploads a SLSA provenance attestation signed with Sigstore.
2. The cluster's admission webhook only allows images whose builder identity is `https://token.actions.githubusercontent.com` for this repo, and whose recorded commit matches a tag you created.
3. Someone builds the same Dockerfile on a laptop and runs `docker push`. It's rejected, because there's no matching builder identity. That's the whole point.

Keep the attestation next to the image. At deploy time, log the digest, commit and builder. Then "what exactly was running?" during an incident is one query, not an archaeology dig through Slack.

## Common mistakes

- **Self-signed attestations** from developer laptops. Anyone who can push can make up provenance.
- **Claiming hermetic builds** while `npm install` pulls from the public registry at 3 a.m. Pin and vendor, or use a verified cache.
- **An SBOM from a different job** than the one that built the image, which is an ingredient list for some other build.
- **Admission checks switched off** in a namespace "for debugging", and never switched back on.
- **Unsigned `latest` tags** that people can still pull. Provenance on digests only helps if deploys use digests.
- **A README badge with nothing behind it:** artefacts still pushed from laptops, provenance generated after the fact, and a mutable `latest` tag. An attacker who can push to the registry wins.

## When not to chase a high SLSA level

Throwaway internal prototypes with no route to production don't need it. Neither does a hackathon image. Firmware built in a certified lab already has a stronger paper trail, so map that trail onto SLSA's terms instead of bolting Sigstore onto it. If you still commit secrets or pipe `curl | bash` in Dockerfiles, fix that first.

And if you can't verify provenance at deploy time, generating attestations is just paperwork. Start by verifying for one production service, then tighten builder isolation.

## Checklist

- Deploys use image digests, and provenance is **verified**, not just stored.
- The builder's identity is narrower than "any engineer's key".
- The SBOM and the provenance come from the same build job.
- An image built on a laptop can't get into the cluster.
