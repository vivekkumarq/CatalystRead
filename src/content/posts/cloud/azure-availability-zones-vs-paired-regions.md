---
title: "Azure Availability Zones vs Paired Regions: Two Different Failure Budgets"
slug: "azure-availability-zones-vs-paired-regions"
description: "Zonal VMs, zone-redundant services, and regional pairs: what a datacenter fire takes, and what a region-level event still takes."
publishedAt: "2026-09-14"
category: "Cloud"
tags:
  - Cloud
  - Azure
  - Reliability
  - Architecture
sources:
  - title: "Azure regions and availability zones"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview"
  - title: "Cross-region replication in Azure: Business continuity and disaster recovery"
    publisher: "Microsoft Learn"
    url: "https://learn.microsoft.com/en-us/azure/reliability/cross-region-replication-azure"
---

Azure has two different ideas that people often confuse:

- **Availability zones** are physically separate datacenters within one region. Each has its own power, cooling and networking.
- **Paired regions** are two regions hundreds of miles apart. Microsoft uses the pair to roll out platform updates one region at a time, and some services replicate between them natively, such as geo-redundant storage.

Putting three VMs in one region without using zones isn't high availability. But spreading everything across three zones and assuming you're protected from a region-wide flood isn't high availability either.

## Zonal versus zone-redundant

- A **zonal** resource is pinned to one zone, say zone 1. If that building goes dark, the resource is gone.
- A **zone-redundant** resource is copied across zones. Examples include ZRS storage, zone-redundant virtual machine scale sets, zone-redundant public IPs and some database tiers. You pay in latency and cost, and in return you survive losing a whole datacenter.

Check each service tier carefully. "Available in zones" does not mean "redundant across zones". A VM in zone 2 with a disk that is also zonal in zone 2 lives and dies with that one zone.

```text
Region West Europe
  Zone 1  Zone 2  Zone 3     ← metro-scale isolation
Paired: West Europe ↔ North Europe   ← hundreds of miles, GRS/GRS-style
```

Load balancers need a zonal or zone-redundant frontend. A standard load balancer set up wrongly can silently drop traffic after a zone fails.

On AKS (Azure Kubernetes Service), node pools can be spread across zones, but etcd and the control plane have their own redundancy rules. Read the AKS SLA page, not a blog post.

## Paired regions are for disaster recovery, not a fourth zone

Region pairs help with recovery that Microsoft runs, and with GRS storage replicating to a specific partner region. They **don't** magically copy your AKS cluster. You still have to design:

- an asynchronous database replica,
- DNS failover,
- stateless compute running in both regions,
- RPO and RTO targets that match asynchronous replication. (RPO is how much recent data you can afford to lose. RTO is how long you can afford to be down.)

Some services offer built-in geo-replication, like Cosmos DB and SQL geo-replication. Others don't.

Platform updates are rolled out to paired regions at different times. That's no reason to skip zones in your main region. Most customer incidents blamed on "Azure being down" are really one zone failing, or one misconfigured deployment.

## How to choose

- **For user latency:** stay in one region and use three zones, if your goal is "survive losing a building".
- **For regulations and disasters:** add a second region, with an RPO you're willing to say out loud.
- **For cost:** ZRS storage and running compute in two places are the big line items.
- **Test failover.** "We have a paired region" that has never been tested is just a wiki page.

## Getting started

Read Microsoft's pages on availability zones and cross-region replication for the exact service tiers you buy. Then draw two diagrams: one where a zone catches fire, and one where you lose the whole region.

If both diagrams end at the same box, you haven't designed for two different failures. You've designed a slogan.
