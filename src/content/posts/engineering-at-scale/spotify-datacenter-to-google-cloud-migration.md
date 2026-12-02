---
title: "Why Spotify Left Its Own Data Centers for Google Cloud"
slug: "spotify-datacenter-to-google-cloud-migration"
description: "How Spotify moved a music streaming service serving hundreds of millions of users off self-managed data centers and onto Google Cloud without a big-bang cutover."
publishedAt: "2025-10-17"
updatedAt: "2026-09-16"
category: "Spotify"
tags:
  - Engineering at Scale
  - Spotify
  - Cloud Infrastructure
  - Migration
---

For its first several years, Spotify ran its backend mainly out of **self-managed data centres**. That was common at the time among infrastructure-heavy companies that wanted full control over hardware and cost.

Around 2015, Spotify announced it would migrate to **Google Cloud Platform (GCP)**.

Its engineering blog later described the decision candidly. It wasn't driven by any single technical failure. It was driven by the growing **operational tax** of running data centres:

- **capacity planning**,
- **hardware procurement** lead times,
- **physical infrastructure** work,

all pulling engineering time away from building product.

## Buying elasticity, instead of building it

Spotify's own account named **elasticity** as the deciding factor.

Music streaming has pronounced usage patterns:

- **daily and weekly** cycles,
- **regional** differences,
- **spikes** around new releases.

Provisioning physical capacity for the **peak** meant paying for **idle hardware** most of the time.

In the cloud, Spotify could provision for **typical** load, and **burst** for peaks. A capital-expenditure and lead-time problem became an **operational** one.

Spotify also cited **managed data infrastructure** (services like **BigQuery** and **Bigtable**). It cut how much undifferentiated infrastructure engineering Spotify's own teams had to build and run, so they could focus on product instead of **keeping databases alive**.

## Migrating a live service without a big-bang cutover

A service used by **hundreds of millions** of people, with strict expectations of always-on playback, ruled out a single flag-day cutover.

Instead:

- the migration ran **service by service**, **team by team**, over roughly **two years**,
- **individual squads** owned the move of **their own** systems, instead of one central team doing a giant lift-and-shift.

That mirrored Spotify's squad culture. The teams that best understood a service's **dependencies and traffic** were the ones responsible for migrating it safely.

**Both environments ran side by side** during the transition. Individual services were cut over once verified, keeping the **blast radius** of each step small.

## How a data-centre-to-cloud move goes wrong

Spotify had to move storage, streaming, and a culture of hardware-tuned services.

**Lift-and-shift that recreates the data centre.** For smaller companies, the failure is a **lift-and-shift of VMs** that recreates the data centre, now with **worse latency** to the database still on-prem.

Borrow a **strangler** approach:

1. Start with **stateless** and **batch** work.
2. Move data with a **long dual-write** period.
3. **Cut reads** over.
4. **Decommission** the old system.

**Network costs.** **Egress** from the cloud to leftover appliances, or to users in unexpected regions, can **erase the hardware savings**. Model it first.

**Photocopied permissions.** A service account copied from a **permissive data-centre firewall** becomes a **cloud blast radius**. Recreate **least privilege**. Don't photocopy.

**DNS TTLs.** DNS TTLs that were fine in a data centre make cloud **failovers feel broken**.

**Capacity planning still exists.** Kubernetes on GCP doesn't remove capacity planning. **Quotas** and **IP address space** still page people.

**Plan for rollback.** Spotify had to keep music playing during the move. Your freeze windows and feature flags should assume a **rollback to the previous environment** for the highest-revenue path.

**Coupling two risks.** Don't **rewrite every service** "while we're in the cloud". That couples two risks.

**Measuring the wrong thing.** Measure a **user-facing** number (stall rate, checkout rate) during each wave. A migration that only tracks **VMs decommissioned** will ship a quieter failure: the same architecture, with a bill that surprises finance in month three.

## What to take away

- A large infrastructure migration is safer done incrementally, service by service, by the teams who understand each service's traffic and failure modes, rather than as one centrally owned cutover.
- When considering managed infrastructure, weigh elasticity and reduced operational burden against losing low-level control. The right call depends on how spiky your load is, and how much undifferentiated infrastructure work you're absorbing.
- Running old and new environments side by side, and cutting over piece by piece as each is verified, reduces the risk of any single step compared with a wholesale switch.
- Letting the team that owns a system also own its migration keeps context where it belongs, instead of making a platform team relearn every consumer's edge cases.
