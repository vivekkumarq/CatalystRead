---
title: "SmartStack: Airbnb's Early Answer to Service Discovery"
slug: "airbnb-smartstack-nerve-synapse-service-discovery"
description: "Before service meshes existed, Airbnb built SmartStack (Nerve and Synapse plus local HAProxy) to make service discovery reliable during its microservices split."
publishedAt: "2025-09-24"
updatedAt: "2026-09-16"
category: "Airbnb"
tags:
  - Engineering at Scale
  - Airbnb
  - Service Discovery
  - Infrastructure
---

As Airbnb began pulling services out of its Rails monolith in the early-to-mid 2010s, a new problem appeared, one that hadn't mattered when everything ran in one process: **how does one service find another**, reliably, while instances come and go under continuous deployment and autoscaling?

- **DNS** was too slow to update, and too coarse for routing based on health.
- **Hardcoded host lists** broke constantly.

Airbnb needed something that tracked which service instances were actually healthy and reachable, in near real time, without a person editing a config file every time a machine was replaced.

## Two jobs: announce, and discover

Airbnb's solution, **SmartStack**, split service discovery into two cleanly separated parts.

**Nerve** ran next to each service instance:

- It health-checked the instance continuously.
- It announced "I'm alive, and here" in a central coordination store (**ZooKeeper**), but only while the check kept passing.

**Synapse** ran on every host that needed to call other services:

- It watched ZooKeeper for the current set of healthy instances of each service it depended on.
- It used that list to keep a **local HAProxy** configuration up to date.

Callers never talked to ZooKeeper, or to a remote discovery service, directly. They just made a normal request to **localhost**, and the Synapse-managed HAProxy routed it to a currently healthy instance somewhere on the network.

## Why a local HAProxy mattered

Routing every call through a local, continuously updated HAProxy, instead of a shared central load balancer, was the core design decision. It had two big benefits.

**It degraded gracefully.** Discovery and routing lived on the same host as the caller. If ZooKeeper briefly became unreachable, Synapse could keep using the last known-good routing table. Every request in the fleet didn't have to block on a live discovery lookup.

**Services didn't need rewriting.** Nobody had to add a discovery-aware client library. Services kept making ordinary HTTP or TCP calls to localhost, and the infrastructure handled the rest. That was a real advantage while migrating dozens of services out of a monolith, when they couldn't all be rewritten at once.

## A forerunner of the service mesh

SmartStack, open-sourced by Airbnb around 2013, came before the term "service mesh". But it solved essentially the problem that Consul, Envoy and Istio later standardized: routing between services that's health-aware, updated dynamically, and kept out of application code.

Airbnb's own infrastructure later moved past SmartStack as the company and the ecosystem matured. But the **sidecar pattern** (a local proxy handling cross-cutting network concerns, so application code doesn't have to) is the same idea underneath modern service meshes.

## What broke as they scaled

**The watch storm.** ZooKeeper-backed discovery looks elegant until every Synapse is watching hundreds of services, so each membership change fans out across the whole fleet.

At Airbnb's scale, ZooKeeper became a chatty control plane:

- sessions expiring,
- thundering herds of re-registrations,
- HAProxy reloads that dropped in-flight connections, if you rewrote the whole config instead of hot-reloading the backends.

**Nerve's health check is a sharp edge.**

- A cheap TCP connect announces processes that accept connections but can't actually serve.
- A deep check of every dependency pulls capacity out whenever a database hiccups.

Operators learned to separate **liveness** ("is the process running?") from **readiness** ("can it serve?"), and to debounce flapping checks.

The local HAProxy also put CPU and file-descriptor load on every application host. And the sidecar still needed connection draining when an instance de-announced, plus a plan for when Synapse itself died.

## The same idea for a smaller team

You can split announcing from discovering without a mesh:

- Keep a file of healthy backends, plus a local proxy, or a client with a cached list.
- Use DNS to bootstrap, not as live membership.
- Health-check the actual process you route to.
- Keep the last known-good list when the control plane is unhappy.
- Debounce health flaps before they rewrite everyone's routing table.

Graduate to ZooKeeper, Consul or Envoy when instance churn and service count make file-based lists a weekly incident.

## What to take away

- Separate "am I healthy and discoverable?" from "who's healthy, and how do I reach them?" Each piece stays simpler, and they can fail independently without a full outage.
- Routing through a per-host proxy that caches the last known-good state stops a brief coordination-service outage from becoming a full request outage.
- A sidecar for discovery and routing lets you change networking infrastructure without rewriting application code. That's especially valuable when migrating step by step.
- Health checks that decide whether an instance announces itself at all (not just checks run by the load balancer) catch a wider range of failures than external checks alone.
