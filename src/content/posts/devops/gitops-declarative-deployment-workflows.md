---
title: "GitOps: Declarative Deployment Workflows Done Right"
slug: "gitops-declarative-deployment-workflows"
description: "How GitOps replaces imperative deploy scripts with a reconciled, auditable source of truth, and the practical patterns for running it well with Argo CD or Flux."
publishedAt: "2025-10-27"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - GitOps
  - Kubernetes
  - DevOps
  - CI/CD
trending: true
---

GitOps can sound like a new name for "keep your infrastructure config in Git", and at a shallow level it is. The part that actually matters is the **reconciliation loop**.

Instead of a CI pipeline pushing changes into a cluster, a controller running **inside** the cluster keeps comparing what's actually running with what Git says should be running, and fixes any difference automatically. That shift, from "push and hope" to "declare and reconcile", is what changes how a team operates.

## Pushing from CI versus pulling into the cluster

A traditional pipeline runs `kubectl apply` or `helm upgrade` as a CI step. That has two problems:

- The cluster's credentials have to live in the CI system.
- If someone later runs a manual `kubectl edit`, nothing notices or corrects it.

A GitOps controller like **Argo CD** or **Flux** flips this around. It runs inside the cluster, watches a Git repository, and pulls changes in on its own schedule.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: payments-api
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/example-org/payments-manifests.git
    targetRevision: main
    path: overlays/production
  destination:
    server: https://kubernetes.default.svc
    namespace: payments
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
```

`selfHeal: true` is what makes drift correction real. If someone manually scales a deployment or edits a ConfigMap in the cluster, Argo CD puts it back to what Git says on its next pass.

That's a deliberate trade-off. It removes the option to "quietly patch production" as a debugging shortcut, and that's exactly the point.

## Laying out the repositories

Most GitOps setups keep the **application source code** and the **deployment manifests** in separate repos. A merge to the app repo makes CI build an image and update a manifest reference, but doesn't touch the cluster itself. The manifests repo is what the GitOps controller actually watches:

```
manifests-repo/
  base/
    deployment.yaml
    service.yaml
    kustomization.yaml
  overlays/
    staging/
      kustomization.yaml
      replica-patch.yaml
    production/
      kustomization.yaml
      replica-patch.yaml
```

**Kustomize overlays** keep the differences between environments visible and reviewable in a pull request, instead of hidden in pipeline variables that only take effect at deploy time.

## Getting the new image tag into Git

One thing GitOps doesn't solve by itself is how a new image tag gets into the manifests repo. There are two common patterns:

- CI commits the updated tag to the manifests repo as its final step.
- A tool, Argo CD Image Updater or Flux's image automation, watches the registry and makes the commit itself.

```yaml
# Flux ImagePolicy example
apiVersion: image.toolkit.fluxcd.io/v1beta2
kind: ImagePolicy
metadata:
  name: payments-api
spec:
  imageRepositoryRef:
    name: payments-api
  policy:
    semver:
      range: ">=1.0.0"
```

Either way, the trigger for every deployment lives in Git history. That's what makes GitOps auditable: every production change traces back to a commit with an author, a timestamp and a diff, instead of a pipeline log that's deleted after 30 days.

## Rollback becomes a git revert

Because the desired state is just a Git commit, rolling back means `git revert` and letting the controller apply the previous state. No separate rollback tooling and no "redeploy the last good build" script to maintain.

The catch is discipline. Manifests must be genuinely declarative, with no imperative steps hidden in post-sync hooks, or the revert won't restore what you expect.

## A worked example

The repo has `env/prod/billing.yaml`, with the image pinned by digest. Argo CD syncs it. After CI builds a new image, a pull request updates the digest. Nobody runs `kubectl apply` against production from a laptop.

If something drifts, Argo shows the difference between live and desired state. Secrets come from an external operator, never as plain text in Git. A broken sync pages the team that owns the app, not a generic cluster channel.

## Common mistakes

- A manual hotfix during an incident that never makes it back into Git.
- Auto-syncing a `latest` tag.
- One repo for 200 apps with no CODEOWNERS.
- Secrets in Git "encrypted" with a key stored in the same repo.
- Sync waves that deadlock.
- Rendering Helm differently on a laptop than in the controller.
- Trying to manage database data through GitOps.
- A wrong path filter that auto-syncs every pull request straight to production.

Here's the classic one: someone `kubectl edit`s a Deployment at 3 a.m. to fix an outage, and the controller reverts the fix, bringing the outage back. Document how to pause syncing during an incident, require reviews, use overlays for production, and keep encryption keys somewhere else.

## When GitOps is the wrong tool

A toy cluster with one app doesn't need it. Cloud IAM managed by Terraform can live next to Kubernetes GitOps rather than inside it. You still need an emergency break-glass procedure: if Git is down at 3 a.m., GitOps mustn't stop you reverting. Don't GitOps laptops. And if the team can't or won't review YAML, or won't stop making manual edits, the process fails whatever tool you use. GitOps shines when many clusters need to converge on the same state, and people can review the diffs.
