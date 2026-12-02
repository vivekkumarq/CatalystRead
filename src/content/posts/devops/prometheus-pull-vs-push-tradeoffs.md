---
title: "Prometheus Pull vs Push: A Tradeoff, Not a Moral Position"
slug: "prometheus-pull-vs-push-tradeoffs"
description: "Scrapes, service discovery, Pushgateway, and OpenTelemetry collectors: when pull is the operational win, and when short-lived jobs need push."
publishedAt: "2026-09-19"
category: "DevOps"
tags:
  - DevOps
  - Prometheus
  - Metrics
  - Observability
sources:
  - title: "Prometheus documentation: scraping"
    publisher: "Prometheus"
    url: "https://prometheus.io/docs/prometheus/latest/getting_started/"
  - title: "When to use the Pushgateway"
    publisher: "Prometheus"
    url: "https://prometheus.io/docs/practices/pushing/"
---

Prometheus **pulls** metrics. It visits each target's `/metrics` HTTP endpoint (**scraping**), with targets found through Kubernetes, Consul or config files. That's the opposite of older tools like Nagios and StatsD, where services **push** their numbers to a central daemon.

The big difference:

- With **pull**, the server knows what **should** exist, so a failed scrape tells you a target is down.
- With **push**, you're hoping the sender is still alive.

Both can mislead you. The Prometheus docs' warnings about the Pushgateway aren't snobbery; they describe real bugs with cardinality and with how long values live.

## Why pull suits long-running services

A Deployment whose pods are discovered through Kubernetes service discovery can be scraped every 15 seconds. Relabelling rules drop the noise. Whether each target is reachable becomes a metric in its own right (`up`). And you can spread scrape load across several Prometheus servers or agents.

You can still overwhelm Prometheus with **high-cardinality** labels, like putting `user_id` on a counter so every user creates a new time series. Neither pull nor push saves you from that.

```text
Prometheus --scrape--> pod:8080/metrics
kube-sd updates targets as pods roll
```

## The batch job problem

Short-lived batch jobs often finish before Prometheus ever scrapes them. That's what the **Pushgateway** is for: the job pushes its metrics there, the Pushgateway keeps the last value, and Prometheus scrapes the gateway.

The classic failure is stale metrics from a job that will never run again, leaving "success=1" showing on a dashboard forever. Delete metric groups when jobs are done, and use recording rules carefully.

The Prometheus authors still prefer a few alternatives when they're possible:

- let the job stay alive long enough to be scraped;
- report completion through logs or traces;
- use the OpenTelemetry Collector with a bounded lifetime.

## Push setups that are honest

Grafana Alloy or the OpenTelemetry Collector can receive OTLP data and **remote-write** it into Prometheus or Mimir. That's a push into the collector, then a write into storage.

This helps with network boundaries. Scraping from a central Prometheus into a locked-down VPC needs extra networking, while a collector next to the workload that remote-writes outward may be easier. And firewalls that block incoming scrapes force you to push anyway.

## Choosing without a flame war

- **Long-running microservices:** pull, with Kubernetes service discovery.
- **Lambda functions and CI jobs:** push, with explicit **deletion of metric groups**, or don't use Prometheus for that heartbeat at all.
- **Multi-tenant setups:** neither model replaces authentication. Protect scrape endpoints and remote-write with bearer tokens.

Read the Pushgateway "when to use" page. Then check your batch jobs' last-success times. If a dashboard shows a job as green when it last ran a quarter ago, you chose push without an expiry. Pull would have shown `up=0`. That's the whole trade-off in one screenshot.
