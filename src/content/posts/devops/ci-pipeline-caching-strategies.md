---
title: "CI Pipeline Caching Strategies That Actually Save Time"
slug: "ci-pipeline-caching-strategies"
description: "Practical caching techniques for CI pipelines, from dependency caches to Docker layer caches, and how to avoid the stale-cache bugs that undo the savings."
publishedAt: "2025-10-13"
updatedAt: "2026-09-16"
category: "DevOps"
tags:
  - CI/CD
  - DevOps
  - Docker
  - Infrastructure
---

A pipeline that reinstalls every dependency and rebuilds everything on every commit isn't just slow. It's expensive, and it teaches engineers to avoid pushing small commits because waiting for feedback is too painful.

Caching fixes both problems, but only if the **cache key** matches how your dependencies actually change. Too broad a key serves stale files; too narrow a key never gets a hit.

## Key the cache on the lockfile

In most pipelines the biggest win is the **dependency cache**, and whether it's correct depends entirely on its key. Key it on a hash of the lockfile, not on a branch name or a fixed string, and the cache is invalidated exactly when dependencies change:

```yaml
# GitHub Actions example
- uses: actions/cache@v4
  with:
    path: ~/.npm
    key: npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
    restore-keys: |
      npm-${{ runner.os }}-
```

The `restore-keys` fallback matters as much as the main key. If there's no exact match, it restores the most recent close match instead of starting from nothing. That still saves most of the download time when the lockfile changed only slightly.

## Cache build outputs, not just dependencies

Dependency caching gets the attention, but caching **build outputs** (compiler output, bundler artefacts) is often a bigger win in larger codebases.

Tools like Turborepo, Nx and Bazel support **remote caching**: a build step that has run once, anywhere, is reused by every later run with the same inputs.

```yaml
- name: Build
  run: npx turbo run build --cache-dir=.turbo
  env:
    TURBO_TOKEN: ${{ secrets.TURBO_TOKEN }}
    TURBO_TEAM: ${{ vars.TURBO_TEAM }}
```

Because cache entries are keyed by content, a developer's local build and CI can share them. A PR that touches one package skips rebuilding the other forty entirely.

## Docker layer caching on throwaway runners

Standard CI runners are thrown away after each job, so Docker's local layer cache doesn't carry over and every build starts cold. BuildKit's registry cache fixes this by pushing cache layers to a registry next to the image:

```bash
docker buildx build \
  --cache-from type=registry,ref=registry.example.com/app:buildcache \
  --cache-to type=registry,ref=registry.example.com/app:buildcache,mode=max \
  --tag registry.example.com/app:${GIT_SHA} \
  --push .
```

`mode=max` caches every intermediate layer, not just the final ones. It uses more registry storage but gets far more hits on multi-stage builds, where early stages are reused by many later ones.

## Avoiding stale-cache bugs

What destroys trust in caching is a cache that quietly serves outdated output after a change its key didn't notice. Two habits prevent most of this.

**Put everything that affects the build into the key**, not just the main lockfile: also `.nvmrc`, Dockerfiles and build config.

**Add a version prefix you can bump by hand:**

```yaml
key: npm-v2-${{ runner.os }}-${{ hashFiles('package-lock.json', '.nvmrc') }}
```

Changing `v2` to `v3` invalidates every existing cache entry instantly. That's the escape hatch you want when the cache gets corrupted, or its format changes, and you need a clean slate without waiting for keys to roll over naturally.

Caching isn't set-and-forget. Watch your cache **hit rate** as a real metric. A dependency cache with a 40% hit rate means the key strategy needs work, not that caching doesn't suit your project.

## A worked example

- Cache the package manager's download directory (`~/.npm`) keyed on `hashFiles` of the lockfile. That's usually better than caching `node_modules`.
- Use BuildKit for Docker layer caching.
- Use a compiler cache, like ccache or Gradle's build cache.
- Give every cache a `restore-keys` fallback to a prefix.
- Measure wall-clock time before and after, on both a cold and a warm runner.

If a cache gets poisoned, bump the key prefix, for example to `v2-`.

## Common mistakes

- Caching a `dist` folder that contains secrets.
- Keys that never change, or keys that always change because they include a timestamp.
- Sharing caches across different operating systems or CPU architectures.
- An npm cache with no lockfile.
- Caches so big they take longer to download than the build itself.
- Stale test caches hiding real failures.
- Caches that are written but never restored.
- Keying `node_modules` only on the branch name, so a lockfile bump on main never reaches feature branches and tests run against yesterday's dependencies.
- Caching Docker layers that contain secrets from build `ARG`s.
- PR pipelines with enough permission to write to the production cache key. That's cache poisoning.

Key on lockfiles and toolchain versions, keep PR caches separate, and never cache credentials.

## When caching isn't the answer

A 20-second build doesn't need it. Caching won't fix a 40-minute end-to-end test suite; split the tests. Don't cache all of `$HOME`. Bazel's hermetic remote cache is a different product altogether. If your runners are short-lived and the cache backend is slow, local disks on long-lived runners may be faster. Don't cache randomised test data, don't use caching to hide an unpinned dependency, and don't cache outputs you can't reproduce. Cache when the key is correct and the time saved clearly outweighs the risk of stale files.
