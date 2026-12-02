---
title: "Presence and Read States: Keeping Millions of Discord Clients in Sync"
slug: "discord-presence-read-states-consistency"
description: "How Discord keeps online status and per-channel read state consistent across millions of simultaneously connected clients without collapsing under fan-out."
publishedAt: "2025-07-15"
updatedAt: "2026-09-16"
category: "Discord"
tags:
  - Engineering at Scale
  - Discord
  - Real-Time Systems
  - Distributed Systems
---

Two of Discord's least glamorous features turn out to be among the hardest to keep consistent at scale:

- the **green dot** showing a user is online (**presence**),
- the **unread indicator** on a channel (**read state**).

**Presence has an extreme fan-out problem.** One user going online or offline potentially has to be pushed to everyone in every server they share. For a popular server, that can mean broadcasting one state change to hundreds of thousands of connected clients at once.

**Read state has a different, equally thorny problem.** It's per user, per channel. It has to update instantly on the device you're reading from, and stay eventually correct on every other device you're logged into, without generating a write for every message you scroll past.

## Presence: an aggressively rate-limited broadcast

Naively, a presence update would go to every member of every shared guild the instant a user's status changed. At Discord's largest server sizes, that doesn't scale.

A large public server can have far more members than could ever be shown live status updates, and most of them aren't even looking at a member list at any given moment.

So Discord's presence system relies on a simple fact: **clients only need presence for the guilds and channels they're actively viewing**. Presence updates are **scoped and rate-limited**, not broadcast unconditionally to everyone with any connection to the user.

The gateway's architecture (Elixir and the BEAM's lightweight processes) is what makes that per-connection, per-subscription filtering practical at Discord's connection count. Each connection's subscriptions can be tracked and evaluated independently.

Discord also had to tackle **reconnect storms** directly. If a large share of a popular server's members reconnect at about the same time (say, after a regional network blip), recalculating presence across the whole guild can spike load sharply for a short window.

That pushed Discord to deliberately **smooth and batch** presence recalculation, instead of recomputing naively on every individual reconnect.

## Read state: sparse bookkeeping that tolerates a little lag

Read state (which messages you've seen in which channels) needs to feel **instant locally**: the unread badge vanishes the moment you open a channel. It also needs to stay reasonably in sync across all your devices, without a database write for every message your client renders.

Discord treats read state as **sparse**. Instead of storing an acknowledgement for every message, it tracks the **last-read position per channel, per user**, updated as you actually read.

Unread counts and mention badges are then computed on demand, by comparing that position with the channel's message stream.

```
client A reads channel  --> ack(last_read_message_id) --> stored per user, per channel
client B (same user)    <-- unread count recomputed from last_read_message_id vs. latest message
```

This accepts a little **eventual consistency** across one user's devices: a brief window where one device hasn't yet learned that another device marked a channel as read.

In exchange, it avoids a far heavier cost of bookkeeping per message per reader, which wouldn't scale to Discord's message volume across millions of connected users.

## "Close enough, instantly" over "exact, eventually"

Both systems make the same deliberate choice: **responsiveness and scalability over perfect real-time accuracy for every observer**.

A presence dot that's occasionally a few seconds stale, or an unread badge that takes a moment to sync across your devices, is an entirely acceptable trade for a system serving these updates to millions of connected clients without buckling under fan-out.

## What broke as they scaled

**Presence fan-out multiplies**: friends × guilds × connections. A celebrity account, or a huge Community server, turns a status flip into a thundering herd.

So Discord's gateway:

- scopes presence to what each client subscribed to (the visible member list, relationships),
- rate-limits bursts,
- treats "online" as approximate.

Reconnect storms after an ISP blip recalculate presence for millions of sessions at once. Without batching, you DDoS yourself with your own green dots.

**Read states failed differently.** A write for every message rendered would drown storage. (The later GC pain in the Go Read States service is a cousin of this workload.)

The last-read message ID per user, per channel, is the compact representation. Mentions still need a few extra bits, so a badge can be right even when the last-read position is stale.

Multi-device sync is **eventual by design**. Fighting for strict linearizability on unread dots would cost far more than users would ever notice.

**Large guilds can't materialize "who's online" as a complete set** for every member. The product UI fibs a little, and has to, so the system survives.

## The same idea for a smaller team

- Broadcast online status only to open sessions that share a room, with a 5 to 30 second debounce.
- Store `last_read_id` per channel, not per message.
- Compute unread from the gap between the latest message ID and `last_read`.
- Accept that phone and desktop badges lag by a moment.
- Use Redis pub/sub until one node can't hold the connection map, then shard by user or guild, as the gateway already does.

## What to take away

- Scope broadcast-style state (like presence) to what each client is actually subscribed to or viewing, instead of pushing every change to every conceivably interested connection.
- Watch for correlated reconnects or resubscribes (regional outages, deploys) that turn a normally cheap recalculation into a load spike, and smooth or batch around them deliberately.
- Track a sparse "last acknowledged position" instead of a record per item, when everything you need (like unread counts) can be derived by comparing that position with a stream.
- Accept eventual consistency across one user's devices for low-stakes state. A few seconds of staleness usually costs users far less than avoiding it costs in infrastructure.
