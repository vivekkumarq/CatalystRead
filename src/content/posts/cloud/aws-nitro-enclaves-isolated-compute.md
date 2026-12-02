---
title: "AWS Nitro Enclaves: Isolated Compute When the Operator Is in the Threat Model"
slug: "aws-nitro-enclaves-isolated-compute"
description: "Enclaves, vsock, attestation documents, and KMS Decrypt that only the enclave can call, plus the operational limits that keep this from being 'just a VM'."
publishedAt: "2026-09-12"
category: "Cloud"
tags:
  - Cloud
  - AWS
  - Confidential Computing
  - Security
sources:
  - title: "Nitro Enclaves User Guide"
    publisher: "Amazon Web Services"
    url: "https://docs.aws.amazon.com/enclaves/latest/user/nitro-enclaves.html"
  - title: "Nitro System"
    publisher: "AWS"
    url: "https://aws.amazon.com/ec2/nitro/"
---

A **Nitro Enclave** is a locked-down virtual machine carved out of a normal EC2 instance (the "parent"). It has:

- no permanent storage,
- no SSH login,
- no operator console,
- and it mostly talks to the outside world through **vsock**, a simple local socket to its parent.

Even the parent can't dump the enclave's memory with ordinary tools.

You use an enclave when your threat model includes the people who can access the instance, a parent operating system that might be compromised, or when you need to prove to AWS KMS (the key management service) that only one specific, measured enclave image can unlock a key.

## Attestation is the whole point

When an enclave starts, Nitro produces an **attestation document**. Think of it as a signed fingerprint of exactly what is running. It contains PCRs (platform configuration registers): hashes of the enclave image, its IAM role and related measurements.

A KMS key policy can require those PCR values, using conditions like `kms:RecipientAttestation:ImageSha384`. Then `Decrypt` only works **from inside** an enclave whose image matches. The parent can pass bytes back and forth over vsock, but it should never see the plaintext keys.

```text
parent  --vsock--> enclave (unwrap DEK via KMS + attestation)
enclave processes payload, returns ciphertext or a token
```

If you skip the attestation-bound KMS policy and just "run the code in an enclave", you're isolated from the parent, but you have no cryptographic proof. If the key policy is loose, anyone who can start a *different* enclave image on a similar instance may still be able to call KMS.

## What makes it hard to run

- **Building:** images are built with `nitro-cli`.
- **Debugging:** you read logs sent over vsock. There's no `ssh`.
- **Sizing:** the enclave's memory and CPUs are taken from the parent. Make the enclave too big and the parent starves.
- **Networking:** there's no easy outbound network. You proxy through the parent, which means the parent is still in the path. It can block traffic or tamper with the encrypted data, so protecting the channel's integrity is your protocol's job.
- **Time and randomness:** these come from Nitro, but still design your protocol so it doesn't rely on the parent being honest about the time.

Enclaves are a poor fit for a general application server. They're a good fit for:

- keeping a TLS private key safe,
- processing payment card (PCI) tokens,
- a small policy engine.

If you start a new enclave for every job, its boot time adds latency. Long-running enclaves are more common.

## Honest limits

- Nitro Enclaves don't replace good IAM hygiene. If the parent can swap the enclave image in an auto-scaling group, and the KMS policy doesn't pin the PCRs, the whole protection falls apart.
- Research on confidential computing describes side-channel attacks. AWS's isolation is strong against an operator casually dumping memory. It isn't a mathematical guarantee against every possible leak.

## Getting started

Read the chapters on attestation and KMS integration in the AWS user guide. Then write a key policy that names the PCRs *before* you write the vsock protocol. The enclave is the vault. The key policy is the lock.
