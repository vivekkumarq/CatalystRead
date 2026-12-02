---
title: "Nix for CI: Reproducible Toolchains Without a Snowflaked Runner Image"
slug: "nix-reproducible-builds-for-ci"
description: "Flakes, nix-shell in GitHub Actions, binary caches, and the difference between bit-reproducible artifacts and 'it built on Tuesday'."
publishedAt: "2026-08-11"
category: "DevOps"
tags:
  - DevOps
  - Nix
  - CI
  - Reproducible Builds
sources:
  - title: "Nix flakes"
    publisher: "Nix manual"
    url: "https://nix.dev/concepts/flakes.html"
  - title: "Reproducible Builds"
    publisher: "reproducible-builds.org"
    url: "https://reproducible-builds.org/"
---

CI images rot. Someone runs `apt-get install` for a compiler on a self-hosted runner, and six months later only that one runner can build the project.

**Nix** takes a different approach. It describes every package as the result of hashed inputs, and a `flake.lock` file pins the exact version of nixpkgs, Nix's package collection. Run the same `nix build` on two machines and you should get the same results (the same "store paths"), as long as you stayed inside Nix's sandbox.

That's a much stronger promise than Docker's `FROM ubuntu:22.04`, which quietly points at a newer image over time unless you pin its digest.

## What CI actually needs

Mostly, CI needs a **development shell** with exactly the JDK, Node and clang versions the repo declares. In GitHub Actions:

1. Install Nix.
2. Run `nix develop --command ./gradlew test`.
3. Cache the Nix store, with Cachix or GitHub's cache of `/nix/store` (used carefully).

**Binary caches**, like cache.nixos.org or Cachix, save you from compiling the whole world on every pull request. Without one, Nix turns into a latency incident.

```nix
# flake.nix sketch
devShells.default = pkgs.mkShell {
  packages = [ pkgs.jdk21 pkgs.nodejs_22 ];
};
```

For true isolation, use **pure** shells, so a developer's personal `~/.npmrc` can't leak into CI.

Nix can't fix a build where a Makefile does `curl | bash` with some unpinned installer. The Makefile is the hole there, not Nix.

## Reproducible versus repeatable

Nix gives you **repeatable inputs**. Getting bit-for-bit identical **outputs** also needs deterministic compilers, no embedded timestamps, and sorted file lists; see the reproducible-builds.org playbook.

Java jars with timestamps, Go binaries affected by module proxy drift, and Docker layers with unpinned `apt` packages will still change between builds. So use Nix to pin the toolchain, and still pin your application's own lockfiles (`package-lock`, Gradle lock).

**Flakes** started as experimental and are now the common pattern for CI. The older `shell.nix` still works, but don't mix the two without documenting which one is the entry point.

## The costs

There's a real learning curve, macOS and Linux behave differently, and colleagues behind a strict corporate proxy may struggle to run `nix develop`. You don't need a Hydra build farm that rebuilds everything. Start with a shell for CI, not by rewriting your whole Linux distribution.

If all you want is "everyone uses the same Node version", a version manager like `asdf` might be enough. If you want "the compiler is a hash recorded in Git", Nix is the tool.

Read nix.dev's guide to flakes, and reproducible-builds.org on what pinning doesn't guarantee. Then make CI fail if it ever uses a JDK installed globally on the runner. The lockfile is the product.
