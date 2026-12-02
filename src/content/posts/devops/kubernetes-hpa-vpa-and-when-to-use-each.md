---
title: "HPA and VPA: Autoscaling Pods Without Oscillating Through PagerDuty"
slug: "kubernetes-hpa-vpa-and-when-to-use-each"
description: "Horizontal versus vertical autoscaling in Kubernetes, custom metrics, and the cooldown and request-sizing mistakes that cause flapping."
publishedAt: "2026-08-26"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - DevOps
  - Kubernetes
  - Autoscaling
  - Reliability
---

Kubernetes has two pod autoscalers, and they solve different problems:

- The **Horizontal Pod Autoscaler** (HPA) adds and removes **copies** of a pod (replicas) based on CPU or a custom signal.
- The **Vertical Pod Autoscaler** (VPA) suggests, or applies, CPU and memory **requests**, so each pod is sized closer to what it really uses.

Run both on the same workload without a plan, and the replica count and the request size end up chasing each other.

## HPA: for load where more copies help

Stateless HTTP services, where each request is roughly the same amount of work, are the ideal case. You need three things.

**Honest requests.** HPA measures usage against **requests**, not limits. If you politely requested 100m of CPU and the pod actually uses 800m, the utilisation number is nonsense and scaling never matches reality.

**A signal that moves before users feel pain.** CPU works until the real bottleneck is a lock, a downstream database, or event-loop lag. Custom metrics, like requests per second per pod, queue depth, or p99 latency through the Prometheus adapter, exist because CPU lied.

**Stabilisation windows.** A delay before scaling down isn't cowardice; traffic is spiky. Scale down the moment a spike ends, like right after a goal in a World Cup final, and you pay the cold-start cost twice when the next spike arrives.

```yaml
behavior:
  scaleDown:
    stabilizationWindowSeconds: 300
    policies:
      - type: Percent
        value: 50
        periodSeconds: 60
```

## VPA: for "this needs more RAM than we guessed"

VPA suits batch jobs, sidecars whose caches slowly grow, and services you can't split into more copies yet.

**Recommendation mode** is the safe default. VPA writes suggested requests, and you apply them in your next deploy. **Auto mode**, which evicts pods to resize them, causes readiness events, so treat it like a rolling deploy, not a quiet background optimiser.

Don't run VPA in auto mode on a latency-sensitive service that HPA also scales on CPU, unless you've read the current Kubernetes docs on how they interact. Changing requests changes utilisation, which changes HPA's replica count, which changes the load per pod, which changes VPA's recommendation. That oscillation looks like "Kubernetes is haunted".

## The cluster autoscaler is a third loop

HPA can ask for 40 pods, but the cluster needs nodes to put them on. If a new node takes eight minutes to arrive, your HPA maximum is fiction during a spike. Keep a small buffer of spare capacity, use in-place scale-up where it exists, or accept that your SLO during a sudden rush includes "we were waiting for VMs".

Autoscaling is a **control system**. Name three things:

- the **setpoint**: target utilisation or lag;
- the **actuator**: replicas, requests or nodes;
- the **delay**.

If you can't draw those three, you're not tuning HPA. You're adding YAML until the staging graph looks calm.

## A worked example of HPA getting it wrong

An HPA targets 70% CPU, pods request 100m, and actually use 600m at 10 requests a second each. Utilisation reads 600%, already at the maximum. But the real limit is a downstream database: more pods mean more connections, and p99 gets **worse**.

The right signal was queue depth, or requests per second per pod, with a maximum replica count tied to the database's connection pool budget. After switching to requests per pod and a 300-second scale-down window, the replica count stops chasing every brief spike.

VPA's recommendation for the same service then shows it really uses 512Mi of memory against 128Mi requested. Apply that on the next deploy, **without** VPA auto-eviction, and re-check HPA afterwards. Higher requests lower the CPU utilisation figure for the same work, so HPA may scale down. Change one loop at a time.

## Common mistakes

- **Fictional requests.** HPA's maths is usage divided by requests, so tiny polite requests guarantee nonsense.
- **HPA and VPA auto on the same pods.** Each change moves the other, and they oscillate. Teams have been paged every night by exactly this loop: VPA raises requests, HPA scales in, the remaining pods run out of memory, and VPA raises again.
- **No maximum replica count.** A retry storm scales to the ceiling and takes the cluster with it. Set a maximum that matches a known downstream budget.
- **Scaling to zero with a latency target.** Cold starts count against the SLO. If you can't afford them, keep a minimum number of replicas.

## When not to autoscale

Sticky in-memory sessions, single-writer leaders and licensed pods with a hard cap don't suit autoscaling. Cron jobs that already request what they need don't either. If your load peaks at a predictable time every day, a scheduled replica count is simpler and easier to explain than a badly tuned HPA. HPA on a single-replica StatefulSet makes no sense, and VPA auto mode is wrong for a latency-critical JVM with no restart budget. Never autoscale on a metric that doesn't actually measure the work.

## Checklist

- Requests match reality, and the HPA signal leads the SLO, whether CPU or custom.
- Scale-down has a stabilisation window, and the maximum replica count is tied to a dependency's budget.
- VPA runs in recommendation mode first, and isn't casually combined with CPU-based HPA.
- The time it takes to add nodes is part of your capacity plan.
