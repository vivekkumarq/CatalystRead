---
title: "GitHub Actions Ephemeral Runners: Isolation Beats a Warm, Dirty Host"
slug: "github-actions-ephemeral-runners"
description: "GitHub-hosted VMs versus autoscaled ephemeral self-hosted: dirty workspaces, credential lifetime, and when Buildkite's similar model is the same idea."
publishedAt: "2026-08-13"
category: "DevOps"
tags:
  - DevOps
  - GitHub Actions
  - CI
  - Security
sources:
  - title: "GitHub-hosted runners"
    publisher: "GitHub Docs"
    url: "https://docs.github.com/en/actions/using-github-hosted-runners/about-github-hosted-runners"
  - title: "Autoscaling with self-hosted runners"
    publisher: "GitHub Docs"
    url: "https://docs.github.com/en/actions/hosting-your-own-runners/autoscaling-with-self-hosted-runners"
---

A CI runner that stays alive for months slowly collects SSH keys, Docker images and `npm` caches from many different repos. That leftover warmth makes builds fast, and it's also a **failure of isolation between jobs**: one job can see what another left behind.

GitHub-hosted runners are **ephemeral**: a fresh virtual machine for each job, built from documented software images. Self-hosted runners are often pets, kept around and lovingly maintained.

The sensible default in 2026, especially for untrusted pull request code: ephemeral runners, one job each, and throw the machine away afterwards, or at least the container.

Buildkite's elastic CI stack and Actions Runner Controller on Kubernetes (or pools of cloud VMs) follow the same design: a job arrives, a runner is created for it, the job ends, the runner is destroyed.

## Why pet runners fail

A self-hosted `actions-runner` on a powerful machine has a lovely warm cache. But a malicious workflow, say from a pull request opened from a fork, can leave behind something like a systemd service that keeps running. Even trusted monorepos leak credentials into workspace folders anyone on the machine can read.

Ephemeral runners should still use **OIDC to your cloud** to get short-lived tokens, instead of long-lived access keys stored on disk:

```yaml
permissions:
  id-token: write
  contents: read
# federate to AWS/GCP; no static keys on the runner
```

**GitHub-hosted** runners give the simplest isolation, at some cost in money and queue time. **Self-hosted ephemeral** runners are for when you need private networks, GPUs or licence servers.

If you can't destroy the VM, run the job in a disposable container, but for hostile PRs, still assume a container escape is possible. Don't run fork PRs on privileged cluster nodes.

## Caching without keeping disks around

The usual objection to ephemeral runners is losing the warm cache. Actions cache and registry caches bring that warmth back without keeping the runner. Nix and container layer caches belong in object storage. A local Docker cache on a pet runner is why people resist going ephemeral; remote BuildKit or registry caching closes that gap.

Keep runner **labels** tidy. Jobs should request a label that only ephemeral pools offer. A forgotten `self-hosted` label on a laptop in a cupboard can end up running production deploys.

## Fork pull requests

Using `pull_request_target` while checking out the untrusted code is a classic security hole. Ephemeral runners don't fix a workflow that checks out an attacker's code and then hands it a `GITHUB_TOKEN` with write access. You need both isolated machines **and** least-privilege tokens.

Read GitHub's docs on hosted runners and autoscaling (and Buildkite's elastic stack, if that's your system). Then list every self-hosted runner by age. Any runner older than a day that still accepts pull requests from forks is an incident waiting to happen.
