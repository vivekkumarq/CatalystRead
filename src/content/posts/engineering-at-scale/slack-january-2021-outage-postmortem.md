---
title: "What Slack's January 2021 Outage Teaches About Cascading Failure"
slug: "slack-january-2021-outage-postmortem"
description: "Inside the public postmortem for Slack's January 2021 outage, where a networking degradation turned into a self-reinforcing overload across the stack."
publishedAt: "2025-10-30"
updatedAt: "2026-09-16"
category: "Slack"
tags:
  - Engineering at Scale
  - Slack
  - Reliability
  - Networking
  - Incident Response
sources:
  - title: "Slack's Outage on January 4th, 2021"
    publisher: "Slack Engineering"
    url: "https://slack.engineering"
---

The **first working Monday of January 2021** was always going to be a heavy-traffic day for Slack.

People were returning from the holidays, opening every workspace, channel and DM they'd left idle for **two weeks**.

Slack had **planned capacity** for a large return-to-work spike.

What actually took the service down **wasn't the traffic spike on its own**. It was:

- a **networking-layer degradation inside AWS**, arriving at **almost the same moment**,
- and the way **Slack's own infrastructure reacted** to it.

That turned a **recoverable** problem into a **prolonged, cascading** outage.

Slack published a **detailed public postmortem** afterwards. It's become a widely cited example of how failure at **one layer** of a stack can **compound through layers** that were never the original problem.

## A network problem that looked like a database problem

**The trigger** was degraded performance in the **AWS networking** Slack depended on.

It showed up first as **increased packet loss and latency** between services, not as an obvious, clearly labelled network outage.

The symptom surfaced as **slow and failing calls** between internal services, including calls that touched the **database tier**.

So on-call engineers had to work through **layers of ambiguous symptoms** before identifying that the root cause sat in the **network layer** at all, rather than in the **database** or **application code** that was **visibly** struggling.

## How the response made things worse, before it made them better

This is the part of the postmortem that gets cited most.

**Slack's autoscaling and provisioning systems**, designed to add capacity automatically in response to load, **themselves depended** on infrastructure degraded by **the same networking issue**.

That created a **bad feedback loop**:

1. The system's **automatic response** to overload was **itself impaired** by what was causing the overload.
2. So capacity that should have come online came online **more slowly** than the situation required.
3. Meanwhile, clients and internal services **retrying failed requests** added **more load** onto an already-degraded network path.

That **compounded** the original problem, instead of backing off from it.

```text
network degradation --> internal calls slow/fail --> retries add load
        |                                                   |
        +---------------- autoscaling impaired <------------+
                    (provisioning depends on the same degraded network)
```

## Why the postmortem mattered beyond that day

What made Slack's write-up valuable to the wider engineering community wasn't the specific AWS dependency. It was the **general shape** of the failure:

1. A **lower layer degrades**.
2. **Higher layers react** in ways that **assume the lower layer is healthy**.
3. **The recovery mechanisms themselves** turn out to **share a fate** with the thing they're meant to recover from.

Slack's follow-up work included examining dependencies between **provisioning and scaling systems** and the infrastructure **they scale**.

They looked specifically for **circular dependencies**, where a system's remediation path **quietly depends** on the exact resource that's failing.

## How cascading outages go wrong, and what to borrow

Public Slack incident writing is useful because the failure is rarely "we forgot high availability". It's a **cascade**:

- a **control-plane** or **cache** issue,
- a **retry storm** from **millions of clients**,
- a **recovery plan** that **itself overloads** the system you're trying to bring back.

**Reconnect budgets.** A mid-size version: a **reconnect budget**. Clients must **back off**, with **jitter** and a **cap**. Otherwise your restoration becomes a **second outage**.

**Load-shed non-critical work** (emoji, presence, search), so **sending messages** can come back first.

**Lying status pages.** **Status pages that lie**, because they depend on the **same DNS or provider** that's down. **Host status independently.**

**Restoration order.** If you warm caches by letting **all traffic in at once**, you **recreate the stampede**.

**Recover in slices**: by workspace, or by region.

**Clients are part of the architecture.** The lesson that transfers: **client behaviour is part of the architecture**.

Desktop apps that **retry immediately** are a **distributed denial of service** on your **own** site. Test that path with Toxiproxy-style stalls.

**Owning the amplification.** **Postmortems that only list vendor root causes** miss the **amplification you own**.

Write down:

- which **queues** you'll **drop**,
- which **features** go **read-only**,
- **who may press the shed button** without a meeting.

Then **rehearse it**. **An outage runbook that's never been run is fiction.**

Slack's scale makes the cascade spectacular. The **same shape** appears at **100k connected clients** too.

## What to take away

- Check whether your autoscaling, provisioning or failover systems depend on the same infrastructure they're meant to protect you from losing. A circular dependency there turns a contained incident into a compounding one.
- Retries without backoff during a degradation add load to an already-struggling system. Make sure retry logic across your whole service graph, not just at the client edge, backs off sensibly.
- A symptom at one layer (database timeouts) doesn't mean the root cause is at that layer. Build enough cross-layer visibility that on-call engineers can tell "the database is the problem" from "the network beneath everything is the problem".
- Publishing a detailed, specific public postmortem after a major incident is valuable in itself. It forces the internal write-up to be equally rigorous, and gives the industry a real case study instead of a vague "we had an outage" notice.
