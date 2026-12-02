---
title: "Blue-Green vs Canary Deployments: Choosing the Right Rollout Strategy"
slug: "blue-green-vs-canary-deployments"
description: "A concrete comparison of blue-green and canary deployment strategies, including the infrastructure they each require and where one clearly beats the other."
publishedAt: "2025-12-08"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - DevOps
  - Kubernetes
  - CI/CD
  - Infrastructure
---

Blue-green and canary deployments solve the same problem: releasing new code without a hard switch-over that exposes every user to a bad build at once. They differ in how much risk you take on, what the infrastructure costs, and how fast you can roll back. Choosing between them isn't about which is "more modern"; it's about which way of failing you'd rather accept.

```flow
{
 "title": "A canary release",
 "metrics": [
  "Traffic on v2",
  "Error rate"
 ],
 "nodes": {
  "u": "👥 Users@0,50",
  "lb": "⚖️ Router@40,50",
  "v1": "🖥️ v1@90,12",
  "v2": "🖥️ v2@90,88"
 },
 "steps": [
  {
   "t": "Everything on v1",
   "s": "All traffic goes to the current version.",
   "go": [
    [
     "u>lb"
    ],
    [
     "lb>v1: 100%"
    ]
   ],
   "m": {
    "Traffic on v2": "0%",
    "Error rate": "0.1%"
   }
  },
  {
   "t": "Send 5% to v2",
   "s": "Deploy v2 next to v1 and route a small slice of users to it.",
   "go": [
    [
     "lb>v1: 95%",
     "lb>v2: 5%"
    ]
   ],
   "m": {
    "Traffic on v2": "5%"
   }
  },
  {
   "t": "Errors climb",
   "tag": "problem",
   "s": "v2's error rate jumps. Only 5% of users are affected.",
   "note": {
    "v2": "!errors"
   },
   "m": {
    "Error rate": "!2.4%"
   }
  },
  {
   "t": "Roll back in seconds",
   "tag": "fix",
   "s": "Send all traffic back to v1. No redeploy needed.",
   "go": [
    [
     "lb>v1: 100%"
    ]
   ],
   "m": {
    "Traffic on v2": "0%",
    "Error rate": "+0.1%"
   }
  },
  {
   "t": "Blue-green, by contrast",
   "tag": "result",
   "s": "Blue-green switches 100% at once to a full second environment. Faster switch, but no gradual check.",
   "k": "Canary limits how many users a bad release can reach."
  }
 ]
}
```

## Blue-green: switch everything at once, switch back at once

Blue-green keeps **two complete, identical production environments**. One (say, blue) serves all live traffic while the other (green) gets the new release. Once green is checked, all traffic switches over in one go, usually at the load balancer or DNS:

```yaml
# Service selector flip is the actual cutover moment
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app: api
    version: green   # was "blue" a moment ago
  ports:
    - port: 80
      targetPort: 8080
```

The big attraction is **rollback speed**. If green misbehaves, you flip the selector back to blue instantly, with no redeploy, because blue never stopped running.

The costs:

- During every release you're running two full production-sized environments, roughly doubling compute spend for that window.
- Anything with state gets harder. Database migrations in particular must work with **both** versions until the switch-over is finished.

## Canary: a little traffic first, then more

A canary release sends a **small slice of real traffic** to the new version while everyone else stays on the stable one. Then it increases that slice as confidence grows, usually gated on error rates and latency rather than a fixed timer. The name comes from the canaries miners took underground as an early warning.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: api
spec:
  strategy:
    canary:
      steps:
        - setWeight: 10
        - pause: { duration: 10m }
        - setWeight: 50
        - pause: { duration: 10m }
        - setWeight: 100
      canaryService: api-canary
      stableService: api-stable
```

Argo Rollouts, or similar controllers on other platforms, can automate the checking. At each step it queries Prometheus for the canary's error rate and aborts the rollout automatically if it crosses a threshold, so nobody has to stare at a dashboard.

The trade-offs:

- **Some real users are exposed.** A bad canary still affects that slice of users during the ramp-up.
- **Rollback isn't instant.** It means shifting the weight back to zero, which can take a few minutes rather than one switch.
- **You need traffic splitting.** It needs request-level weighted routing, from a service mesh or ingress controller, which blue-green doesn't need at all.

## When each one fits

**Blue-green** suits services where a bad deploy is catastrophic and must be reversible in seconds, like payments or login, and where running two full environments is affordable. It's a poor fit for services with expensive-to-copy state, such as a large cache that would have to be warmed twice.

**Canary** suits high-traffic services, where a small slice of traffic gives you a meaningful signal on error rates and latency quickly, and where the team has built the traffic-splitting and automatic analysis needed to make it genuinely safer, not just slower.

For a low-traffic internal service, a 10% canary might see so few requests that a real problem doesn't become statistically visible until you're already at 100%. There, blue-green's clean on-or-off switch is often the more honest safety net.

Many mature platforms use both: blue-green for a handful of critical, stateful services, and canary for high-volume stateless ones where gradual exposure earns its complexity.

## A real way this goes wrong

A blue-green switch sends 100% of traffic to a build, but the database schema has already been migrated in a way the old build can't read. Rollback to the old environment is instant, and it then starts writing a second, incompatible version of rows. A 5% canary would have shown errors on the new write path first.

The opposite mistake: a canary so small and sticky that only internal IP addresses ever reach it, followed by a 100% push at 6 p.m. on a Friday.

The underlying mistake is a rollout strategy with no compatibility window and no real sample of traffic. Use expand-and-contract schema changes, watch one key metric, and cap how many users a mistake can reach.

## When neither is right

Blue-green is wrong if you can't afford two copies of a stateful system. A canary is useless if you have no metrics to judge it by. Don't canary a one-way data rewrite. And sometimes a feature flag on a single behaviour beats any fleet-wide strategy.

Pick blue-green for all-or-nothing switches you've tested; pick canary when you need statistical confidence across varied real traffic. And if a staging dry-run at production-like volume doesn't show the benefit, ship a smaller version you can revert in one deploy.
