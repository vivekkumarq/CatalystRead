---
title: "Docker Image Layers and Build Cache Optimization"
slug: "docker-image-layers-and-build-cache-optimization"
description: "How Docker's layer cache actually works under the hood, and the Dockerfile patterns that keep builds fast instead of quietly rebuilding everything."
publishedAt: "2025-09-02"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - Docker
  - DevOps
  - CI/CD
  - Containers
---

Most teams write a Dockerfile once, watch it build, and never think about it again, until CI takes twelve minutes for a one-line change. The cause is nearly always the **build cache**: one badly placed instruction near the top of the file that forces every step below it to rebuild every time.

Understanding how Docker decides what to reuse is the difference between a two-second rebuild and a full rebuild from scratch.

## How Docker decides what to reuse

Each instruction in a Dockerfile produces a **layer**. Docker reuses a cached layer if the instruction and its inputs haven't changed:

- For `RUN`, it compares the command text.
- For `COPY` and `ADD`, it compares a checksum of the **files** being copied, not just the command.

Here's the important part: as soon as one layer misses the cache, **every layer after it** rebuilds too, even if nothing below actually changed.

That's why you install dependencies **before** copying in your application code:

```dockerfile
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:20-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
```

`package-lock.json` rarely changes between commits, so the `npm ci` layer stays cached on most builds. Only the final `COPY . .` and the build step pay for the code you actually changed.

## Order instructions from stable to changing

A good rule: order instructions from **least** to **most** frequently changing.

1. Operating system packages change rarely, so they go first.
2. Application dependencies change occasionally.
3. Source code changes constantly, so it goes last.

Break that order and you turn a stable base into a moving target:

```dockerfile
# Bad: source copied before dependency install
COPY . .
RUN pip install -r requirements.txt

# Better: dependency manifest copied separately
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
```

The "bad" version reinstalls every pip package on every code change, because `COPY . .` includes source files that change all the time.

## Multi-stage builds: smaller images, cleaner caching

**Multi-stage builds** don't just shrink the final image. They also keep cache-busting work away from what you ship. Compilers, build tools and test dependencies live in an early stage and never reach the final image:

```dockerfile
FROM golang:1.22 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /app ./cmd/server

FROM gcr.io/distroless/static-debian12
COPY --from=builder /app /app
ENTRYPOINT ["/app"]
```

The final **distroless** stage has no shell and no package manager, so there's very little for an attacker to use, while the builder stage still gets full caching.

## BuildKit cache mounts

Package managers like `apt`, `npm` and `go mod` keep their own download caches, and those are wiped between builds unless you keep them. BuildKit's `--mount=type=cache` keeps them without baking them into the image:

```dockerfile
RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    go build -o /app ./cmd/server
```

That cache survives between builds on the same builder, separately from the layer cache. It matters a lot for languages with slow compilers.

In CI, pair it with a remote cache (`--cache-to type=registry`), so short-lived runners start with a warm cache instead of a cold one every time.

Getting layer order right and adding cache mounts usually cuts build times by more than half on real images. It costs nothing at runtime; it's purely build-time discipline.

## A real way this goes wrong

A Dockerfile does `COPY .` early, then `RUN npm install`. Any README edit busts the dependency cache and adds 4 minutes to CI. A secret set with `ENV` in one layer stays in the image history even after it's "deleted" in a later one. Multi-stage builds are skipped, so compilers ship to production.

The fixes: copy lockfiles first, run installs, copy source last, use multi-stage builds, and scan image history for secrets.

## When this isn't worth the effort

Fine-tuning layers won't help if every build downloads half the internet from an unpinned base tag. Don't squash layers to hide secrets either; they're still in older tags. A 20-line image is fine as it is. Cache discipline pays off when CI minutes and deploy size are real costs.
