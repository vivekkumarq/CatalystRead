---
title: "Cloud Cost Optimization Tactics That Don't Sacrifice Reliability"
slug: "cloud-cost-optimization-tactics"
description: "Concrete cloud cost optimization tactics, from rightsizing to commitment discounts, ranked by effort versus savings so you know where to start."
publishedAt: "2025-10-20"
updatedAt: "2026-09-16"
category: "Cloud"
tags:
  - Cloud
  - AWS
  - Cost Optimization
  - Infrastructure
---

Cloud cost projects tend to swing between two extremes. Either there's a blanket cut across everything that eats into your reliability margins, or an endless audit produces a spreadsheet nobody acts on.

The tactics that really move the bill are a short list. Most of them are safe to apply without touching anything that affects availability.

## Rightsize first

The biggest, lowest-risk saving is almost always **rightsizing**: matching instance sizes and resource requests to what your workloads actually use, instead of what someone set "to be safe" at launch. Cloud providers' cost tools show you this directly:

```bash
aws ce get-rightsizing-recommendation \
  --service AmazonEC2 \
  --configuration '{"RecommendationTarget":"SAME_INSTANCE_FAMILY"}'
```

In Kubernetes, pod resource requests are a common source of waste. If a pod requests `2` CPUs "to be safe" but actually uses 300m (0.3 of a CPU), the scheduler reserves capacity that's never used, and you end up running more nodes than you need.

The Vertical Pod Autoscaler, in recommendation-only mode, shows you this gap without changing anything automatically:

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: checkout-vpa
spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: checkout
  updatePolicy:
    updateMode: "Off"  # recommendation only, doesn't auto-apply
```

## Commit to your steady baseline

For workloads with a stable, predictable floor, **reserved instances** or **savings plans** give you a big discount, often 30 to 50% off on-demand prices, in exchange for committing to a certain amount of usage. Note that it's the floor, not the peak.

```bash
aws ce get-savings-plans-purchase-recommendation \
  --savings-plans-type COMPUTE_SP \
  --term-in-years ONE_YEAR \
  --payment-option NO_UPFRONT
```

The key rule: commit only to your floor. Size the commitment against your *minimum* steady usage over the last few months. Cover anything above that with on-demand or spot capacity. If you commit based on a temporary traffic spike, you lock in costs for capacity you may stop using.

## Use spot instances for work that can be interrupted

**Spot instances** run at 60 to 90% off on-demand prices. The catch is that the cloud provider can take the capacity back at short notice. They're great for work that can be stopped and restarted: batch jobs, CI runners and stateless workers.

```yaml
# Karpenter NodePool example targeting spot capacity
apiVersion: karpenter.sh/v1
kind: NodePool
spec:
  template:
    spec:
      requirements:
        - key: karpenter.sh/capacity-type
          operator: In
          values: ["spot"]
```

Spot is a poor fit for anything stateful or latency-sensitive, where being interrupted mid-request causes failures users can see. But for a CI fleet, or a batch data pipeline that already retries, it's close to free savings.

## Storage and data transfer: the quiet costs

Compute gets all the attention. But storage in the wrong class, and data moving between availability zones or regions, often make up a bigger and less visible share of the bill than people expect. For example:

- Data written once and rarely read, sitting in S3 Standard instead of Infrequent Access.
- A chatty set of microservices sending heavy traffic across availability zones, when they could sit together.

Both add up quietly over a billing month.

```bash
aws ce get-cost-and-usage \
  --time-period Start=2026-01-01,End=2026-02-01 \
  --granularity MONTHLY \
  --metrics "UnblendedCost" \
  --group-by Type=DIMENSION,Key=USAGE_TYPE
```

Grouping Cost Explorer results by **usage type**, not just by service, is usually what reveals these. If a line like `DataTransfer-Regional-Bytes` is a large share of your EC2 spend, look at your architecture. Don't just accept it as a fixed cost of doing business.

## A practical checklist

- **Rightsize:** if p95 CPU is 15% on a 4xlarge, move to a smaller instance and add autoscaling.
- **Disks:** measure before choosing between gp3 and io2.
- **Idle environments:** turn off non-production at night, on a schedule the on-call team knows about.
- **Storage:** set S3 lifecycle rules to move old data to cheaper classes.
- **Commitments:** buy discounts only once your baseline is stable.
- **Reporting:** send a weekly report on cost per checkout (or per unit of business), not just the total bill.
- **Tags:** tag everything with `service` and `env`, and don't allow untagged spend.

## Common mistakes

- Removing redundancy to save money.
- Buying reserved instances for a service you're about to delete.
- Running a stateful primary database on spot, with no plan for interruptions.
- "Optimizations" that cost more in engineering time than they save on the bill.
- Ignoring data transfer costs.
- An autoscaler with `min=10` that never changes.
- FinOps dashboards that nobody owns.
- Rightsizing from a week of *average CPU* when the app is really limited by memory.

## A real way this goes wrong

Finance demands a 30% cut. Someone turns off the NAT gateway, halves the RDS database, and deletes an "unused" EBS volume that turns out to be the only copy of a queue. The bill drops, and so does checkout.

Cost work needs the same change management as reliability work:

1. Find the real waste: idle resources, the wrong sizes, forgotten snapshots.
2. Simulate the change.
3. Make the change with a way to roll back.

Set up cost tags first, or you'll cut the wrong team's resources.

## When not to optimize

- During an incident.
- On a $20 sandbox.
- Rewriting everything for Graviton without a performance test.
- If a product has no users, turn it off. That beats any Kubernetes tuning.
- Negotiating enterprise discounts isn't something engineers should do alone.
- "Move to serverless" isn't a cost plan unless you've measured it.
- If the product is still finding product-market fit and the bill is tiny next to engineering salaries, focus on the product.

Optimize once you have tags, a clear owner for each cost, and a reliability floor you won't go below.
