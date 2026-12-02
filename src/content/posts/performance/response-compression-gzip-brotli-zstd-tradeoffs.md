---
title: "Response Compression: gzip, Brotli, and zstd Trade-offs"
slug: "response-compression-gzip-brotli-zstd-tradeoffs"
description: "A practical comparison of gzip, Brotli, and zstd for HTTP response compression, covering ratio, CPU cost, and where each one actually wins."
publishedAt: "2025-12-05"
updatedAt: "2026-09-16"
category: "Performance"
tags:
  - Performance
  - Backend Engineering
  - Networking
---

Compression is one of the cheapest, lowest-risk performance wins there is, and most teams switch it on once and never think about it again. That's usually fine. But the gap between gzip, Brotli and zstd is big enough that "just turn on gzip" leaves real bandwidth and speed on the table for busy services.

## The three options

**gzip** has been the default for two decades. Every client supports it and it's cheap to compute. Its compression ratio is decent but not great, and at higher levels the CPU cost climbs faster than the savings, so most setups cap it around level 6.

**Brotli**, developed at Google, usually beats gzip by 15 to 25% on text like HTML, CSS and JSON. Much of that comes from a built-in dictionary trained on common web content. The cost is compression time: at its highest settings Brotli is much slower than gzip. That's why it's often used for files compressed ahead of time, rather than compressed on the fly for each response.

**zstd** (Zstandard), from Meta, is the newer option and the one to watch. It compresses about as well as Brotli, but much faster, and you can push it to higher levels without hitting gzip's steep CPU cliff. Browser support for zstd has been catching up but still lags gzip and Brotli, so you need a fallback.

## Static versus dynamic responses

For **static files** (JavaScript bundles, CSS, fonts), compress once at build time with the highest settings and serve the pre-compressed file. CPU cost doesn't matter here; you pay it once, not on every request.

```nginx
# Serve precompressed files when available, fall back to on-the-fly gzip
location / {
    brotli_static on;
    gzip_static on;
    gzip on;
    gzip_comp_level 5;
    gzip_types text/plain text/css application/json application/javascript;
}
```

For **dynamic responses** (API JSON, server-rendered HTML), compression happens on every request, so CPU cost is a real concern. This is where zstd's speed matters most: it gives you better compression than gzip without adding noticeable latency or CPU load under traffic.

## Choose by content type

Already-compressed formats, like JPEG, PNG, video and most modern archives, gain nothing from another pass; it just wastes CPU, so skip them. Text formats are where compression pays off, often shrinking payloads by 70 to 90%. It's like vacuum-packing clothes: it helps a lot for a sweater and does nothing for a brick.

## A sensible default

Read the client's `Accept-Encoding` header and serve the best format it supports:

- Brotli or zstd for pre-compressed static files;
- gzip as the universal fallback;
- zstd for dynamic API responses, if your CDN and clients support it.

Set compression levels based on measured spare CPU, not defaults. A service that's already CPU-bound should stay conservative; one with headroom can use higher levels for noticeably smaller payloads.

Whatever you choose, measure the real savings on real responses, not synthetic benchmarks. Gains on highly repetitive test data rarely match what you see on varied production JSON.

## A worked example

- Static files are pre-compressed as `.br` and `.gz` on the CDN, and `Accept-Encoding` picks Brotli.
- Dynamic JSON uses gzip or zstd at a modest level, 4 to 6, to keep CPU in check.
- Responses under 1 KB and already-compressed images are skipped.
- Responses carry `Vary: Accept-Encoding`.
- You benchmark CPU against bytes saved on a typical 200 KB JSON response.

Use HTTP/3 plus zstd where your stack supports it, with gzip as the fallback.

## Common mistakes

- Compressing JPEGs, which makes them bigger and slower.
- High-quality Brotli on every dynamic request, which adds latency.
- Missing `Vary: Accept-Encoding`, so the wrong encoding gets cached.
- Compressing twice.
- Compressing responses that contain secrets next to user input. That allows BREACH-style attacks, so disable compression for those responses.
- Buffers that are too small.
- An nginx `gzip_types` list that forgets `application/json`.
- gzip level 9 on a tiny 400-byte JSON API, burning more time in CPU than it saves in bytes.
- A CDN that decompresses and recompresses with a worse algorithm.

## When compression isn't the answer

Tiny, already-minified files gain little. End-to-end encrypted blobs can't be usefully compressed by a CDN. If your origin is CPU-bound and sends huge JSON, shrink the payload first; don't compress to hide an oversized API, paginate it. Video has its own codecs. And if your clients are IoT devices with no decoder, send responses uncompressed. Turn compression on for text at scale, within a CPU budget.
