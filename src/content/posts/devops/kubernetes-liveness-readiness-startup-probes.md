---
title: "Kubernetes Liveness, Readiness, and Startup Probes, Explained Properly"
slug: "kubernetes-liveness-readiness-startup-probes"
description: "The difference between liveness, readiness, and startup probes in Kubernetes, and the common misconfigurations that cause restart loops and dropped traffic."
publishedAt: "2025-09-15"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - Kubernetes
  - DevOps
  - Containers
  - Infrastructure
---

Kubernetes **probes** are regular health checks that Kubernetes runs against your pods. They're simple to configure and dangerously easy to misuse. Get them wrong and you'll see one of two failures:

- pods stuck in an endless restart loop during a slow startup;
- traffic sent to a pod that isn't actually ready to handle it.

Both are avoidable once you understand what each probe is for.

```flow
{
 "title": "Readiness versus liveness",
 "nodes": {
  "svc": "⚖️ Service@0,50",
  "pod": "📦 Pod@50,50",
  "kubelet": "🧭 kubelet@100,50"
 },
 "steps": [
  {
   "t": "Starting up",
   "s": "A Java pod takes 40 seconds to warm up. A **startup** probe gives it that time before other checks begin.",
   "add": "pod kubelet kubelet-pod",
   "note": {
    "pod": "starting"
   }
  },
  {
   "t": "Ready for traffic?",
   "s": "The **readiness** probe passes, so the Service starts sending requests to it.",
   "go": [
    [
     "kubelet>pod: GET /ready"
    ],
    [
     "pod>kubelet: 200"
    ],
    [
     "svc>pod: traffic"
    ]
   ]
  },
  {
   "t": "Database blip",
   "tag": "problem",
   "s": "The database is briefly unreachable. Readiness fails, so the pod is taken out of the Service. It is **not** restarted.",
   "go": [
    [
     "kubelet>pod: GET /ready"
    ],
    [
     "pod>kubelet!: 503"
    ]
   ],
   "cut": "svc-pod"
  },
  {
   "t": "Truly stuck",
   "s": "If the process deadlocks, the **liveness** probe fails and kubelet restarts the container.",
   "go": [
    [
     "kubelet>pod: GET /live"
    ],
    [
     "pod>kubelet!: timeout"
    ]
   ],
   "down": "pod"
  },
  {
   "t": "The rule",
   "tag": "result",
   "s": "Keep liveness cheap and local; never check the database in it, or a database outage restarts every pod at once.",
   "up": "pod",
   "k": "Readiness says not right now; liveness says restart me."
  }
 ]
}
```

## Three probes, three different jobs

| Probe | The question it answers | What happens if it fails |
| ----- | ----------------------- | ------------------------ |
| **Liveness** | Is this process still working, or is it stuck? | The container is killed and restarted |
| **Readiness** | Should this pod receive traffic right now? | It's removed from the Service, but not restarted |
| **Startup** | Has the pod finished booting yet? | Other probes wait until it passes |

They sound similar but control completely different behaviour, and mixing them up causes most probe-related incidents.

```yaml
apiVersion: v1
kind: Pod
spec:
  containers:
    - name: api
      image: registry.example.com/api:1.4.2
      startupProbe:
        httpGet:
          path: /healthz
          port: 8080
        failureThreshold: 30
        periodSeconds: 2
      livenessProbe:
        httpGet:
          path: /healthz
          port: 8080
        periodSeconds: 10
        failureThreshold: 3
      readinessProbe:
        httpGet:
          path: /ready
          port: 8080
        periodSeconds: 5
        failureThreshold: 2
```

Notice the startup probe allows 30 failures, checked every 2 seconds. That gives the container up to a full minute to boot before liveness checks even begin. Without it, a slow-starting JVM, or a service warming a big in-memory cache, gets killed by the liveness probe before it finishes starting, restarts, and gets killed again.

## Why liveness and readiness shouldn't share an endpoint

A common mistake is pointing both probes at one handler that returns 200 whenever the process is running. That mixes up "alive" with "ready to serve", and it's usually wrong both ways:

- A pod can be **alive but not ready**: still connecting to the database, or waiting on a dependency during a rolling restart.
- A pod that's normally ready should **never be killed** just because a dependency has a brief hiccup.

The **readiness** endpoint should check what affects the pod's ability to serve requests correctly right now: database connection, cache warm-up, downstream API health. The **liveness** endpoint should check only whether the process itself is frozen or unresponsive. Nothing external.

```yaml
livenessProbe:
  exec:
    command: ["/bin/sh", "-c", "kill -0 $(cat /var/run/app.pid)"]
  periodSeconds: 15
readinessProbe:
  httpGet:
    path: /ready
    port: 8080
  periodSeconds: 5
```

## Thresholds and the restart-loop trap

If a liveness probe is too strict compared with how long normal slow moments can last (a garbage-collection pause, a burst of load), pods get killed in the middle of requests under perfectly normal conditions.

A common incident pattern: a service runs fine under light load, then gets restarted over and over the moment traffic spikes, because GC pauses run longer than the liveness timeout.

The fix is almost never "make the probe more lenient forever". It's separating the three concerns:

- **slow startup** goes to the startup probe;
- **temporary unavailability** goes to the readiness probe;
- **real deadlock detection** goes to the liveness probe, with a wide enough margin that normal load never trips it.

A good starting point: set `initialDelaySeconds` on liveness to zero and let the startup probe handle the boot period, keep liveness checks cheap and free of dependencies, and make readiness the only probe allowed to fail because of external systems.

## A worked example

- **Startup:** an HTTP check on `/startup` that only passes once migrations or warm-up are done, with a high `failureThreshold`.
- **Liveness:** a cheap `/live` endpoint that never touches the database.
- **Readiness:** `/ready`, which checks the database.

Now a frozen deadlock fails liveness and the pod restarts. A database blip fails readiness, so the pod drops out of the Service temporarily, without restarting. It's also a good idea to serve probes on a separate management port.

## Common mistakes

- **A liveness probe that hits the database.** When the database has a blip, every pod restarts at once, they all stampede the database when they come back, and the system may never recover.
- **One URL for all three probes.**
- **Timeouts that are too aggressive.**
- **No startup probe on a slow JVM,** so liveness kills it while it's still booting.
- **No readiness probe,** so the Service sends traffic to a process still loading caches.
- **Exec probes** that start expensive processes every few seconds.
- **Readiness that never turns true** because of a dependency you don't control.
- **gRPC services without a proper gRPC probe.**

## When probes are the wrong tool

Jobs and CronJobs should run to completion, so don't liveness-loop them forever. Pods in DaemonSets may still want probes, but restarting node-level infrastructure is a special case. If your app can't offer a cheap liveness endpoint, fix the app. Probes aren't SLOs. Sidecars need their own probes, or a shared startup delay. And don't use liveness restarts to paper over a deadlock you should be debugging. Give each probe its own meaning, or you'll end up DDoSing yourself.
