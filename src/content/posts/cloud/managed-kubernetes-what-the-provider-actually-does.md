---
title: "Managed Kubernetes: What the Provider Actually Does for You"
slug: "managed-kubernetes-what-the-provider-actually-does"
description: "EKS, GKE, and AKS all promise to take Kubernetes operations off your plate, but the actual division of responsibility is narrower than most teams assume."
publishedAt: "2025-12-15"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Kubernetes
  - Cloud
  - AWS
  - Infrastructure
---

"Managed Kubernetes" sounds like the provider runs everything for you. In a sales call, the phrase does a lot of quiet work. In reality, EKS, GKE and AKS take much less off your plate than it suggests.

The **control plane** (the brain of the cluster) really is managed. Almost everything else is still your job: managing nodes, upgrades, add-ons and every workload running on top. You just get better tools than you would running Kubernetes from scratch.

## What "managed control plane" covers

The provider runs and patches the main control plane parts:

- the **API server**, which every command goes through,
- **etcd**, the database that stores the cluster's state,
- the **scheduler**, which decides where pods run,
- the **controller manager**, which keeps things in their desired state.

It also guarantees their availability under the service SLA. That's a real burden removed. Backing up and restoring etcd, keeping the API server highly available, and patching control plane versions are hard to do well. Getting them for a flat hourly fee (or free, with some providers) is real value.

```bash
# You don't manage this, the provider does
aws eks describe-cluster --name prod-cluster --query 'cluster.status'
# "ACTIVE" — control plane health is the provider's problem
```

What it doesn't cover: anything running on the worker nodes. That's still your cluster to run.

## Node management is still mostly yours

Even with managed node groups, you still:

- choose instance types,
- size node pools,
- decide how often node operating systems get patched (unless you use a fully managed option like EKS Auto Mode or GKE Autopilot),
- set up autoscaling correctly.

```yaml
# EKS managed node group — provider handles node provisioning lifecycle,
# you still choose instance types, scaling bounds, and AMI update cadence
apiVersion: eksctl.io/v1alpha5
kind: ClusterConfig
managedNodeGroups:
  - name: general-purpose
    instanceType: m6i.large
    minSize: 3
    maxSize: 20
    desiredCapacity: 5
    updateConfig:
      maxUnavailablePercentage: 25
```

**Fully managed node options** (GKE Autopilot, EKS Auto Mode) go further. They create, size and patch nodes for you, based on what your workloads request. But they cost noticeably more, and restrict which pod settings you can use. Privileged containers and hostPath volumes are commonly blocked.

That's a different, higher level of "managed" than a standard node group. Judge it on its own terms. Don't assume every managed Kubernetes offering sits at the same point on this scale.

## Upgrades need you

The provider usually starts or schedules control plane upgrades. But these are all your responsibility:

- upgrading node groups,
- making sure in-cluster add-ons work with the new version,
- and most importantly, making sure **your own workloads** work with the new Kubernetes version.

```bash
# You still need to check this before every control plane upgrade
kubectl get apiservices | grep -v Local
kubectl deprecations  # via kubent or similar, checking for removed APIs
```

If an upgrade removes a deprecated API that your Helm charts still use, your deployments break the moment it lands, however smoothly the provider's own upgrade went.

So before any planned upgrade:

1. Test it on a staging cluster first.
2. Run a deprecation scanner like `kubent` or `pluto`.

This isn't busywork. It's the part of "managed" Kubernetes the provider explicitly leaves to you.

## What to budget engineering time for

Running managed Kubernetes well still needs ongoing work on:

- RBAC (who can do what) and network policies,
- resource requests and limits for workloads,
- tuning the cluster autoscaler or Karpenter,
- keeping add-ons up to date: ingress controllers, cert-manager, a service mesh,
- security patching for everything running inside the cluster.

The provider removes a big, genuinely hard burden. But "managed" means "the control plane is managed", not "you need less than zero people on Kubernetes operations". Plan staffing and on-call with that in mind, especially in the first year, when most of these gaps get discovered the hard way.

## A real way this goes wrong

A team picks a managed control plane and assumes patching, etcd backups and node security fixes are all "handled". Their nodes run an ancient machine image, because the node group was pinned to an old version.

When the provider upgrades the control plane, a deprecated API the app still uses breaks at 2 a.m.

The mistake was confusing "they run etcd" with "they run your cluster". You still own node images, add-ons, PodDisruptionBudgets and API versions. Read your provider's shared-responsibility page, and put node upgrades on a calendar, with a staging cluster to test them on.

## When Kubernetes isn't the answer

- If you need one VM running one process, Kubernetes is too much.
- If your team can't staff upgrades, don't adopt it.
- Don't buy a cluster to run one scheduled job.
- A PaaS or serverless platform may be cheaper.
- Running Kubernetes entirely yourself is the wrong default for most product teams.

Use a managed control plane when you really need Kubernetes features and are ready to pay the remaining operational cost. Try changes in staging with realistic load first, and keep each step small enough to undo in one deploy.
