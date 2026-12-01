---
title: "Load Balancing Strategies: L4 vs. L7"
slug: "load-balancing-l4-vs-l7"
description: "Transport-layer and application-layer load balancers make routing decisions with very different visibility, here's what each one trades off."
publishedAt: "2025-07-07"
updatedAt: "2026-09-16"
category: "System Design"
tags:
  - System Design
  - Networking
  - Scalability
  - Backend Engineering
---

"Load balancer" is one name for two quite different things. They work at different layers of the network and see very different amounts of your traffic. Choosing between them comes down to one question: how much does the balancer need to understand about a request to send it to the right place?

```flow
{
 "title": "L4 versus L7: what the balancer can see",
 "nodes": {
  "u": "👥 Users@0,50",
  "lb": "⚖️ Load balancer@38,50",
  "api": "🖥️ /api servers@90,8",
  "img": "🖥️ /images servers@90,92"
 },
 "steps": [
  {
   "t": "L4 sees addresses",
   "s": "A layer-4 balancer only sees IPs and ports. It picks a server per connection and passes bytes through without reading them. Very fast.",
   "go": [
    [
     "u>lb: TCP :443"
    ],
    [
     "lb>api: same connection"
    ]
   ]
  },
  {
   "t": "L7 reads the request",
   "tag": "idea",
   "s": "A layer-7 balancer ends the HTTPS connection, reads the path and headers, then decides. `/api` goes one way, `/images` another.",
   "go": [
    [
     "u>lb: GET /images/a.png"
    ],
    [
     "lb>img: route by path"
    ]
   ]
  },
  {
   "t": "Smarter, more work",
   "s": "L7 can retry, rewrite headers and do canary splits, but it decrypts every request, so it costs more CPU.",
   "note": {
    "lb": "TLS ends here"
   }
  },
  {
   "t": "A slow server",
   "tag": "problem",
   "s": "With long-lived connections, L4 keeps sending a connection's requests to the same server even when it's struggling. L7 balances each request.",
   "note": {
    "api": "!slow"
   }
  },
  {
   "t": "Common setup",
   "tag": "result",
   "s": "Many stacks use both: L4 at the edge for raw throughput, L7 in front of services for routing.",
   "k": "L4 balances connections; L7 balances requests."
  }
 ]
}
```

## Layer 4: it only sees addresses

A **layer 4** (L4) load balancer works at the transport layer. All it sees are IP addresses and port numbers. When a connection opens, it picks a backend server once, then forwards every packet of that connection there without looking inside.

```text
Client ---TCP SYN---> L4 LB ---picks backend by hash(src_ip,src_port)---> Backend
Client <--------------------- all subsequent packets on this connection -->
```

Because it never reads the request, it's fast and works with any protocol. That makes it the right choice for plain TCP services, database proxies, or anything that isn't HTTP. Its weakness is the flip side: it can't route by URL path, header or cookie, because it never looks at them.

## Layer 7: it reads the request

A **layer 7** (L7) load balancer ends the incoming connection, reads the actual HTTP request, and decides where to send it based on what's inside: the path, the host name, a cookie, the method. Then it opens its own connection to the chosen server.

```yaml
# Example: path-based routing, the defining L7 capability
rules:
  - path: /api/orders/*
    backend: orders-service
  - path: /api/search/*
    backend: search-service
  - host: admin.example.com
    backend: admin-service
```

This is what lets one load balancer act as an API gateway. One address fans out to many services by URL, and it can also handle HTTPS, add headers and retry failed requests in one place. The cost is real: reading HTTP, and decrypting and re-encrypting HTTPS, all add delay and CPU work that an L4 balancer never pays.

## The practical differences

| | L4 | L7 |
| - | -- | -- |
| Sees | IP + port | Full request (path, headers, cookies) |
| Routing granularity | Per-connection | Per-request |
| TLS | Usually passthrough | Usually terminates |
| Latency overhead | Minimal | Higher (parsing, possible re-encryption) |
| Fits | Raw TCP, databases, non-HTTP protocols | HTTP/gRPC microservices, API gateways |

One detail catches people out. An L4 balancer chooses per **connection**, not per request. A long-lived connection, like a WebSocket or a gRPC channel, stays on one server the whole time. That's great for stateful streams, but it breaks fair sharing for HTTP clients that open one connection and send thousands of requests through it: all of them land on the same server.

## What most real setups look like

Production systems often use both. An L4 balancer sits at the edge, handling raw volume and soaking up attacks, and passes traffic to L7 balancers or a service mesh that do the routing, retries and monitoring.

Ask what the next hop needs to know to route the traffic correctly. If it's just "which healthy server", stay at L4 and keep the speed. If it depends on what's in the request, you need L7 and its cost.

## A worked example

An L4 network load balancer spreads TCP or UDP connections, and HTTPS may be decrypted further back. An L7 HTTP load balancer sends `/api` to one service and `/images` to another, returns 503 while draining a server, and can use sticky cookies if you really need them.

Health checks differ too: an L4 check only confirms the port accepts a connection, while an L7 check calls something like `GET /health` and reads the answer. Pick L4 for raw throughput or protocols it can't read; pick L7 for HTTP routing and a web application firewall.

For gRPC, which runs over HTTP/2, you need an L7 balancer that understands HTTP/2, or long streams will break.

## Common mistakes

- An L4 health check that passes while the HTTP app inside is frozen.
- Sticky sessions hiding a bug where the app keeps state it shouldn't.
- An L7 balancer buffering responses and breaking WebSockets.
- Idle timeouts on the balancer shorter than the app expects.
- An L7 balancer making HTTPS calls to backends without checking their certificates.
- "Least connections" balancing that goes uneven because of long-lived connections.
- An L4 setup pinning users to a dying server through one long connection.
- Health checks hitting `/` while the app's real readiness check says "not ready".
- Using DNS round-robin as the only balancing, with no health checks at all.

## When you don't need one, or not this one

A single server doesn't need a load balancer. Don't put an L7 balancer in front of a non-HTTP protocol unless you know it can read it. In a service mesh, the client itself can balance (gRPC can do this), so you don't need four balancers stacked up. Choosing between a global anycast setup and regional balancers is a product and latency decision, not an L4-versus-L7 question. And don't use the balancer as a place for authorisation logic that belongs in the service.
