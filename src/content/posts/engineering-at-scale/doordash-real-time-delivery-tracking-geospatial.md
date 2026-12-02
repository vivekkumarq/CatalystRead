---
title: "How DoorDash Streams a Dasher's Location to Your Phone in Real Time"
slug: "doordash-real-time-delivery-tracking-geospatial"
description: "Behind DoorDash's live delivery map is a pipeline that balances Dasher battery life against location freshness across millions of concurrent deliveries."
publishedAt: "2025-07-14"
updatedAt: "2026-09-16"
category: "DoorDash"
tags:
  - Engineering at Scale
  - DoorDash
  - Geospatial
  - Real-Time Systems
  - Mobile
sources:
  - title: "DoorDash Engineering Blog"
    publisher: "DoorDash"
    url: "https://careers.doordash.com/blog"
---

Watching a little car icon glide across a map towards your address is one of the most reassuring parts of ordering delivery. From the customer's side, it looks simple: a dot moves, and an ETA counts down.

Underneath, DoorDash has to:

1. continuously **collect** location data from Dashers' phones,
2. push it through a **backend pipeline**,
3. **fan it out** to exactly the right customer's app,

all within a couple of seconds, across a fleet making millions of deliveries at once.

The challenge is less about any single piece of that pipeline, and more about the **trade-offs at every layer**:

- how often to ask a Dasher's phone for its location,
- how to route each update to the one customer who needs it,
- how to make a stream of separate GPS pings look like smooth motion on a map.

## Fresh location versus battery life

The most basic tension:

- **More frequent GPS pings** give a more accurate, up-to-date position.
- But GPS polling and network transmission both **drain the Dasher's battery**. That's a real cost for someone who may be on shift for hours.

DoorDash **varies the ping frequency by context**, instead of polling at one fixed rate.

A Dasher actively heading to a drop-off, with an order in hand, needs more frequent updates than one sitting idle waiting for an assignment. The active delivery leg is exactly when the customer is watching the map most closely, and precise ETAs matter most.

## Getting updates to the right customer, not everyone

At any moment, a huge number of deliveries are in flight. But each customer only cares about **their own** Dasher's location.

So the system can't broadcast every update to every connected client. It must route each Dasher's position **specifically to the customer** (and the merchant, where relevant) tracking that delivery.

This targeted fan-out, scoped to one order rather than broadcast platform-wide, keeps bandwidth and server load proportional to **active deliveries**, not to the whole user base.

```text
Dasher app --location ping--> backend ingestion
                                    |
                         route by active order_id
                                    |
                     push to that order's customer app
                     (and merchant app, where relevant)
```

## Smoothing raw GPS into a believable path

Raw GPS coordinates arriving every few seconds would make the map marker visibly **jump** from point to point, instead of gliding.

So the app **interpolates** between received positions, animating the marker smoothly along a plausible path, instead of snapping it to each new raw coordinate.

That's a purely presentational layer on top of the data pipeline. But it matters enormously for how trustworthy the tracking feels to a customer watching it.

## ETAs that update as reality changes

The live location feed doesn't only drive the map. It also feeds the **estimated arrival time**, which recalculates as the Dasher's real position and current traffic drift away from the original estimate.

An ETA that never updates once the Dasher is on the road quickly loses a customer's trust, the first time it turns out to be wrong.

## What broke as they scaled

**GPS every second is a tax.** GPS at once a second for every Dasher is a battery and bandwidth tax. And a map that jumps 80 metres because of a canyon of tall buildings destroys trust.

DoorDash has to sample location based on speed and on proximity to the pickup and drop-off: denser near the restaurant and the customer, sparser on a highway. Then it smooths. **Raw points aren't a product.**

**Fan-out is like Discord's presence problem, with a moving point.** Only the consumer (and maybe the merchant) for *this* delivery should get updates, not the whole city.

A pub/sub channel keyed by delivery ID, with the consumer's app subscribed for the life of the order, keeps the firehose bounded.

Millions of concurrent deliveries still need a **geospatial index** for "which Dashers are near this store?" for dispatch. That's a different query from "tell this one phone the next latitude and longitude".

**The map and the ETA must agree.** ETA is a model sitting on top of noisy GPS, traffic and parking. If the map shows the Dasher two blocks away, while the ETA says 20 minutes, users believe neither.

The tracking pipeline and the ETA service have to share one view of the world, or at least not contradict each other in the UI.

## The same idea for a smaller team

- Ping location every few seconds near the destination, and every 15 to 30 seconds otherwise.
- Push to the one client that needs it, via a WebSocket or FCM.
- Snap to roads if you must, but never invent a path through a river.
- Compute the ETA from remaining distance plus a simple speed estimate.
- Add map-matching when users complain about pins teleporting, not before.

## What to take away

- Vary the frequency of any expensive client-side operation (GPS polling, sensor reads) by context, instead of polling at one fixed rate everywhere.
- Route real-time updates only to the consumers who need them, instead of broadcasting to everyone connected.
- Smooth or interpolate sparse real-world data on the client before displaying it. Raw, discrete updates often look worse than they need to.
- Recompute downstream estimates like ETAs continuously as new real data arrives, instead of treating the first estimate as fixed.
