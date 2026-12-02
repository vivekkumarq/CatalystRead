---
title: "Autoscaling Policies That Actually Work Under Real Traffic"
slug: "autoscaling-policies-that-actually-work"
description: "Why naive CPU-based autoscaling fails under real traffic patterns, and the metric choices and tuning that make autoscaling respond correctly instead of thrashing."
publishedAt: "2026-01-19"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - Kubernetes
  - Autoscaling
  - Infrastructure
---

On paper, autoscaling is simple: add servers when load is high, remove them when it's low. But the default setup most teams ship, scaling on CPU with the default thresholds, usually does one of two things. It reacts too late to real traffic spikes, or it flips back and forth between scaling up and down during normal ups and downs.

Getting autoscaling to actually follow your load means choosing the right signal to watch, and tuning how fast it reacts. Just switching it on isn't enough.

## CPU is often the wrong signal

For services that do a lot of computation, CPU use rises with load. But many services are **I/O-bound**: they spend most of their time waiting on a database, an external API or a queue. For these, CPU can stay low even when the service is overloaded and requests are piling up.

Picture a service that has run out of database connections. It might sit at 20% CPU while response times climb into seconds. CPU-based autoscaling never kicks in, because it's watching the wrong thing.

Instead, scale on a metric that reflects the real bottleneck:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: checkout-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: checkout
  minReplicas: 3
  maxReplicas: 30
  metrics:
    - type: Pods
      pods:
        metric:
          name: http_requests_in_flight
        target:
          type: AverageValue
          averageValue: "50"
```

This Kubernetes HorizontalPodAutoscaler (HPA) scales on requests in progress per pod, instead of CPU. Good signals include:

- requests in progress,
- queue depth,
- how full the connection pool is.

Kubernetes doesn't track these on its own, so you have to expose them, commonly with Prometheus and the Prometheus Adapter. But it's the difference between autoscaling that responds to real trouble and autoscaling that can't see it.

## Reaction speed: not too jumpy, not too slow

If you scale too eagerly on short spikes, the number of replicas swings up and down: scale up, traffic settles, scale down, traffic spikes again, repeat. That wastes the time spent starting new pods. If new pods take a while to get ready, it can even make things less stable.

**Stabilization windows** smooth this out. They require a metric to stay high (or low) for a while before the autoscaler acts:

```yaml
behavior:
  scaleUp:
    stabilizationWindowSeconds: 0
    policies:
      - type: Percent
        value: 100
        periodSeconds: 60
  scaleDown:
    stabilizationWindowSeconds: 300
    policies:
      - type: Percent
        value: 10
        periodSeconds: 60
```

The two directions are deliberately different:

- **Scale up fast.** No waiting, and capacity may double within a minute. Having too few servers during a real spike causes errors users can see.
- **Scale down slowly.** Wait five minutes, then remove at most 10% of capacity per minute. Having a few too many servers for a while only costs money. Scaling down too fast risks removing capacity just before the next burst.

## Scale ahead of predictable patterns

Some services have a strong daily or weekly rhythm, for example traffic that reliably climbs every weekday at 9 a.m. Purely reactive autoscaling always lags behind that spike, by however long new pods take to get ready. For a service that starts slowly (a JVM warming up, or a cache being filled), that gap can really hurt.

Scheduled or predictive scaling fixes this by raising the minimum number of replicas before the known busy period:

```yaml
# Scheduled minimum replica floor ahead of known daily traffic pattern
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
spec:
  triggers:
    - type: cron
      metadata:
        timezone: America/New_York
        start: 0 8 * * 1-5
        end: 0 19 * * 1-5
        desiredReplicas: "10"
```

This doesn't replace reactive scaling. It sets a floor, so enough capacity is already warm before the predictable spike arrives, while reactive scaling still handles anything beyond what the schedule expected.

Together, a scheduled floor plus reactive scaling based on the real bottleneck cover both the predictable and the surprising parts of real traffic much better than either one alone.

## A real way this goes wrong

A Java service has an HPA set to scale at 70% CPU. The real bottleneck is a full connection pool, so the service sits at 40% CPU while latency climbs, and nothing scales out.

When CPU finally rises, the new pods all rush the database at once and make things worse. The cooldown is 30 seconds, so the replica graph looks like a saw blade.

The mistakes: scaling on a metric that doesn't reflect the bottleneck, with no sensible maximum, and ignoring queue depth. The fix:

1. Scale on the thing that's actually saturated: requests in progress, queue lag or memory.
2. Cap the number of replicas at what your database can handle.
3. Load-test the scale-up path.
4. Try it in staging with production-like traffic. If it doesn't help there, ship a smaller change that you can undo in one deploy.

## When autoscaling is the wrong tool

- A stateful service that must run as a single instance.
- A worker limited by a software licence.
- A batch job that should just be a queue consumer with a fixed count.
- It won't fix a slow, badly written query.
- Don't autoscale your database with the same simple CPU rule.
- For a known daily peak, scheduled capacity may beat reactive scaling.

Use autoscaling when load is spiky, your metric honestly reflects the bottleneck, and the systems behind your service have room to handle more traffic.
