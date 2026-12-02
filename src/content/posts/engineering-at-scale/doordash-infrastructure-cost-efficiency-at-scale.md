---
title: "Keeping Infrastructure Costs Sane While DoorDash Kept Growing"
slug: "doordash-infrastructure-cost-efficiency-at-scale"
description: "As order volume climbed, DoorDash treated infrastructure cost as an engineering metric teams could see and act on, not just a line on a finance report."
publishedAt: "2026-05-30"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Cloud Infrastructure
  - Cost Optimization
  - Kubernetes
sources:
  - title: "DoorDash Engineering Blog"
    publisher: "DoorDash"
    url: "https://careers.doordash.com/blog"
---

Cloud infrastructure cost tends to **scale with traffic by default**. For a company growing as fast as DoorDash, that default becomes a real problem.

- A cost base that grows linearly with orders leaves no room for the efficiency that's supposed to come with scale.
- If infrastructure spend is just a finance line item, reviewed quarterly after the fact, the engineers making day-to-day decisions never see the cost of their choices.

DoorDash's response was to pull cost **into engineering**: a metric teams could see, measure and act on directly, rather than something a separate team cleaned up after the bill arrived.

## Matching capacity to a lunch-and-dinner business

DoorDash's traffic isn't flat. It peaks sharply around **lunch and dinner**, and drops a lot overnight. A fixed fleet sized for the peak wastes money for most of the day.

**Autoscaling** compute (especially on Kubernetes) to follow real demand is one of the most direct levers:

- capacity ramps up **ahead of** the dinner rush,
- and scales back down overnight,

instead of running a peak-sized fleet around the clock out of caution.

```text
Static fleet:   fixed capacity, sized for peak, idle overnight
Autoscaled:     capacity tracks real demand
                lunch/dinner peaks -> scale up
                overnight trough   -> scale down
```

## Showing cost where engineering decisions happen

A cloud bill reviewed by finance at the end of the month tells you **what happened**, not what to do differently. It certainly doesn't tell an individual engineer what their service costs, relative to the value it delivers.

DoorDash's approach:

- **Normalize cost against a real unit of business activity**: cost per order, or cost per API call for a given service.
- **Show that number to the team that owns the service**, in the same dashboards and tools they already use for reliability and performance.

A team that sees its own cost per order trending the wrong way has a concrete signal to act on. An aggregate company-wide bill never gives you that.

## Data infrastructure costs grow quietly

Compute is the most visible lever. But **data infrastructure** (event streams, logs, analytics warehouses) grows in step with the business, and can quietly become just as big if nobody manages it.

The less glamorous, but consequential, parts of a cost effort at this scale:

- **retention policies** on high-volume data like event logs and Kafka topics,
- **storage tiering**, so older, rarely accessed data moves to cheaper storage classes instead of sitting in expensive hot storage forever.

### Reserved and spot capacity for predictable workloads

- For workloads with a **steady, predictable baseline**, committing to **reserved capacity** in advance is meaningfully cheaper than paying on-demand rates all the time.
- **Elastic workloads that tolerate interruption** can use **spot capacity** for further savings.

Getting the mix right means actually knowing which workloads are steady and which are bursty. That classification has to be revisited as traffic patterns and the list of services keep changing.

## What broke as they scaled

**Demand is bimodal.** Lunch and dinner. Weekends and weekdays. Super Bowl Sunday versus a random Tuesday. A fleet sized for the peak, 24 hours a day, is a finance incident.

DoorDash's cost writing treats autoscaling, bin-packing, and switching off capacity in the trough as **engineering**, not a surprise on the cloud bill.

**Data systems are a second, quieter peak.** Default microservice sprawl, plus Kafka, plus warehouses, plus ML training, creates a second peak that **doesn't follow order volume**. Data systems grow with the events you *keep*, not just the orders you *serve*.

**Cost that only lives in FinOps spreadsheets never changes code.** Putting dollars on the same dashboards as latency, tagged by team and service, is what actually makes decisions happen: adding a cache, changing a partition, asking "do we really need this topic?"

Rightsizing and reserved capacity help. But the **structural** wins come from dropping duplicate pipelines, and not keeping debug-level events forever.

**Cost and reliability interact.** Spot instances and aggressive scale-down affect reliability. A trough strategy that's too aggressive turns the first 10 minutes of lunch into an outage. Cost and load-shedding are the same system.

## The same idea for a smaller team

- Tag every cloud resource with an owner.
- Graph spend next to request rate.
- Autoscale on a schedule around your real peaks.
- Delete the unused Kafka topic, and the idle RDS instance.
- Sample your logs.

Don't buy a cost platform before your resources even have names on them.

## What to take away

- Autoscale capacity to follow your real demand curve, instead of provisioning statically for peak load around the clock.
- Normalize infrastructure cost against a real unit of business activity, and show it to the engineers who own each service.
- Review data retention and storage tiering regularly. Data costs grow quietly, and are easy to overlook next to compute.
- Match reserved, on-demand and spot capacity to how predictable each workload is, and revisit that as traffic patterns change.
