---
title: "Spinnaker: How Netflix Turned Deployment Into a Repeatable Pipeline"
slug: "netflix-spinnaker-multi-cloud-continuous-delivery"
description: "Why Netflix built Spinnaker to standardize continuous delivery across hundreds of teams and multiple cloud providers instead of scripting deploys by hand."
publishedAt: "2025-09-22"
updatedAt: "2026-09-16"
category: "Netflix"
tags:
  - Engineering at Scale
  - Netflix
  - Continuous Delivery
  - Cloud Infrastructure
sources:
  - title: "Netflix Technology Blog"
    publisher: "Netflix"
    url: "https://netflixtechblog.com"
  - title: "Spinnaker"
    publisher: "Netflix Open Source"
    url: "https://netflix.github.io"
---

Netflix's shift to microservices on AWS solved a **scaling** problem, and created a **deployment** one.

There were **hundreds of independent services**:

- each owned by a **different team**,
- each needing to ship code **safely and often**,
- **without** a central release train slowing everyone to the pace of the most cautious team.

Netflix's earlier deployment tooling, **Asgard**, handled AWS deployments well. But it was tied to **one cloud provider**, and a simpler era of the company's infrastructure.

As deployment needs grew more complex (canary analysis, multi-region rollouts, eventually multiple cloud targets), the team built **Spinnaker** as its successor.

## Pipelines are the unit of delivery

Spinnaker's core abstraction is the **pipeline**: a defined sequence of **stages**. For example:

1. **Bake** a new image.
2. **Deploy** to a test environment.
3. Run **automated canary analysis**.
4. Deploy to a **percentage** of production.
5. **Wait** for a manual judgement.
6. Deploy to **the rest**.

A team configures it **once**, then **reuses** it for every release.

That's a deliberate move away from deployment as **ad hoc scripts**, run by whoever's on call. Towards deployment as a **versioned, auditable, repeatable artifact**, which looks the same at 2 a.m. as in the middle of a Tuesday stand-up.

**Safety built into the path.** Because pipelines are **declarative** and **stage-based**, Spinnaker could build safety mechanisms **directly into the deployment process**, instead of bolting them on afterwards.

**Automated canary analysis** compares metrics from a **small slice** of new-version traffic against a **baseline**, before committing to a full rollout.

If the canary looks unhealthy, the pipeline can **roll back automatically**, without a person needing to notice and intervene first.

## Multi-cloud by design, not by accident

A defining architectural decision was to support **multiple cloud providers** through a **pluggable provider model**:

- AWS, where Netflix's own infrastructure lived,
- but also Google Cloud Platform, Azure, Kubernetes, and others.

**Netflix's own production use stayed AWS-centric.**

But because Spinnaker was **multi-cloud from early on**, its deployment abstractions (clusters, server groups, load balancers) were **never hard-coded** to one provider's API.

That mattered enormously once Netflix **open-sourced** Spinnaker, and other companies started running it against their own, often **non-AWS**, infrastructure.

**That generality drove adoption.** Multi-cloud generality became one of Spinnaker's biggest **adoption drivers** outside Netflix.

Companies running **Kubernetes**, or a **mix** of cloud providers, could get the same pipeline-and-canary model Netflix built for itself, through the same tool.

That's a big part of why Spinnaker became widely adopted continuous-delivery infrastructure across the industry, not a Netflix-only tool.

## Judgement stages, and organizational reality

**Not every deployment should be fully automatic.**

Spinnaker's pipelines explicitly support **manual judgement stages**: points where a pipeline **pauses** and waits for a person to approve continuing.

That's not a compromise on automation. It's a recognition that **different services have different risk profiles**:

- A **low-traffic internal tool** might deploy fully automatically, end to end.
- A **customer-facing payment path** might need a person to **eyeball the canary results** before rolling out to full production.

**Letting each team configure that trade-off** for its own service, instead of imposing **one deployment policy** company-wide, was central to broad adoption across teams with very different risk tolerances.

## How a multi-cloud delivery plane goes wrong

Spinnaker made multi-cloud deployment look like a pipeline of stages: bake, deploy, verify, promote.

**Every snowflake encoded in JSON.** Mid-size teams install it, then **encode every snowflake in JSON**, until nobody can change a server group without a platform engineer.

Borrow the **stage model** instead, on top of the orchestrator you **already have** (GitHub Actions talking to Kubernetes, or a lighter CD tool):

- an artifact goes **in**,
- **health checks**,
- a **canary**,
- **fast rollback**.

**A canary watching the wrong metrics.** A canary compares the **wrong metrics**, declares success, and **100%** of traffic follows a **memory leak**.

**Images that differ from CI.** **Baked images** that differ from what developers ran in CI, because a late package update snuck in. **Pin everything.**

**Multi-cloud without a reason.** **Multi-cloud Spinnaker without a real multi-cloud need** adds **two IAM models**, and a lowest-common-denominator networking story.

**Two owners for one resource.** The pipeline is the only source of truth, **while Terraform also mutates** the same autoscaling group. **Pick an owner.**

**Undrained connections.** **Red/black deploys** that forget to **drain connections** drop in-flight streams. Painful for video, and for any long poll.

Borrow **connection draining**, and **session-aware cutover**.

**Pipeline editors with too much power.** If your deploy tool can reach every cluster, it's a **production credential**.

Treat **pipeline editors** like production access, with **two-person review** on new bake configurations.

## What to take away

- Model deployment as a declarative, reusable pipeline, instead of a collection of ad hoc scripts. It becomes auditable, and consistent across teams.
- Build automated canary analysis into the deployment path itself, not as a separate manual step someone has to remember.
- Make abstractions provider-agnostic, even if you only run on one provider today. The flexibility pays off when your infrastructure changes.
- Let each team choose its own balance of automation and human judgement per service, instead of one deployment policy company-wide.
- Treat rollback as a first-class pipeline stage, not an emergency manual procedure improvised during an incident.
