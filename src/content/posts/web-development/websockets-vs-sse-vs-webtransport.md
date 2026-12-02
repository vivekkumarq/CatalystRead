---
title: "WebSockets vs. Server-Sent Events vs. WebTransport"
slug: "websockets-vs-sse-vs-webtransport"
description: "A practical comparison of WebSockets, Server-Sent Events, and WebTransport to help pick the right real-time transport for a given use case."
publishedAt: "2026-07-21"
updatedAt: "2026-09-16"
category: "Web Development"
tags:
  - Web Development
  - Real-Time
  - WebSockets
  - Networking
---

Many teams reach for WebSockets for anything "real-time". Often that's the wrong choice. WebSockets mean managing a two-way connection and writing your own reconnection logic. That's real work you don't need if data only ever flows one way.

Choosing between the three options mostly comes down to one question: **does the client need to keep sending data, or only receive it?**

## Server-Sent Events: one way, and simpler than people think

Server-Sent Events (SSE) are a normal HTTP response that the server keeps open and keeps writing to, in a format called `text/event-stream`. Data flows from server to browser only. The browser's `EventSource` API reconnects automatically if the connection drops, so there's no reconnection code to write.

```javascript
const events = new EventSource('/api/notifications');

events.addEventListener('message', (e) => {
  const data = JSON.parse(e.data);
  showNotification(data);
});

events.addEventListener('error', () => {
  // EventSource retries automatically; this fires per failed attempt
  console.warn('Connection lost, retrying...');
});
```

On the server, it's just a long-running HTTP response with a special content type:

```
Content-Type: text/event-stream

data: {"type": "order_shipped", "orderId": 4521}

data: {"type": "price_drop", "productId": 8832}

```

Because SSE is ordinary HTTP, it works through existing proxies and load balancers with no special setup. It's basically a request that keeps streaming.

The main limit is the browser's cap on connections per site. Over HTTP/1.1, six open `EventSource` connections to the same site use up all the browser's connections to it. HTTP/2 removes this limit by sharing one connection between many streams.

## WebSockets: both ways, more to manage

When the client also sends messages often, as in a shared document editor, a multiplayer game or a chat app, WebSockets are the natural fit. The cost is that you manage the connection yourself:

```javascript
const socket = new WebSocket('wss://api.example.com/chat');

socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'join', room: 'general' })));
socket.addEventListener('message', (e) => renderMessage(JSON.parse(e.data)));
socket.addEventListener('close', () => scheduleReconnect()); // no automatic retry, unlike SSE
```

Unlike `EventSource`, a closed `WebSocket` does not reconnect on its own. You have to notice the close, wait a bit longer between each retry (backoff), and restore whatever state the server needs after reconnecting.

## WebTransport: fast streams that can drop packets

WebTransport runs over HTTP/3 and QUIC. Its stand-out feature is that, as well as reliable streams, it can send **unreliable, unordered datagrams**: small messages that might get lost and might arrive out of order. Neither WebSockets nor SSE can do that, because both run on TCP, which always delivers everything in order.

```javascript
const transport = new WebTransport('https://example.com/webtransport');
await transport.ready;

const writer = transport.datagrams.writable.getWriter();
await writer.write(new Uint8Array([/* game state delta */]));
```

Why would you want messages that can get lost? Think of player positions in a multiplayer game. If one update is lost, the next one replaces it anyway. With TCP, one lost packet holds up every message behind it, even the ones that arrived fine, until it is resent. This is called head-of-line blocking. It hurts most on unreliable networks, like a phone switching cell towers or busy Wi-Fi, where TCP-based connections visibly freeze and QUIC's independent streams keep going.

## How to choose

- **Server to client only, and you want it simple:** SSE.
- **Both sides send regularly:** WebSockets. Still the safer default, because almost every proxy and load balancer supports them.
- **Both ways, some loss is fine, and latency really matters:** WebTransport, if your setup supports HTTP/3. Check that your CDN and proxies actually support it in production first. HTTP/3 support is still less common than HTTP/2.
- **Normal request and response:** plain HTTP. None of these.

## Examples

- **Stock prices to 50,000 browsers:** SSE from a fan-out service. It's one-way, works well with HTTP/2, and reconnects automatically, using `Last-Event-ID` to pick up where it left off.
- **A shared document editor:** WebSocket, with a defined message format and a regular heartbeat.
- **A game that can tolerate lost packets:** WebTransport where the browsers you support allow it, otherwise WebSocket.

Load-test SSE and WebSockets through your own proxy. Some CDNs buffer SSE badly, which delays every message.

## Common mistakes

- A proxy that closes connections after a period of silence, with no heartbeat to keep them alive.
- SSE over HTTP/1.1 using up one of the browser's few connection slots.
- Using a WebSocket for a single request and response.
- Using a WebSocket for one-way server updates, then fighting proxies that buffer it and kill it when idle.
- Trying to send binary data or uploads through SSE. It only carries text, and only from server to client.
- No backpressure: the server sends faster than the client can process.
- Needing sticky sessions (each client always goes to the same server) while the load balancer spreads requests round-robin.
- WebTransport blocked on corporate networks.
- JSON messages with no size limit.

## When none of these is right

- For a notification badge count, checking every 30 seconds (polling) is enough.
- WebSockets are the wrong tool for normal create, read, update and delete requests. Use HTTP.
- WebTransport is the wrong default for a simple dashboard if you aren't sure about Safari support or the proxies in between.
- Don't use any of them as a job queue between your backend services. Use a message broker.

Match the tool to which way the data flows and what kind of data it is.
