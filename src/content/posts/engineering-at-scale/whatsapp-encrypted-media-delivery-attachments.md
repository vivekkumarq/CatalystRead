---
title: "Encrypting and Distributing Billions of Photos and Videos on WhatsApp"
slug: "whatsapp-encrypted-media-delivery-attachments"
description: "How WhatsApp delivers encrypted media efficiently by separating attachment transfer from message delivery and verifying content by hash."
publishedAt: "2025-10-20"
updatedAt: "2026-09-16"
category: "WhatsApp"
tags:
  - Engineering at Scale
  - WhatsApp
  - Cryptography
  - Media
---

**Sending a photo** is a completely different engineering problem from **sending a text**.

- **A text** fits easily in **one small packet**, pushed through the same real-time pipe as everything else.
- **A photo or video** can be **megabytes**. It has to survive **spotty mobile uploads** without corruption.

And once WhatsApp rolled out **end-to-end encryption** everywhere, media also had to:

- stay **unreadable to WhatsApp's own servers**,
- while still being **efficiently delivered** to a recipient who might be **offline for hours**.

Treating media exactly like a chat message would have meant **one** of two bad options:

- **bloating** the messaging pipeline with **huge payloads**, or
- **weakening** the encryption guarantee to make server-side handling easier.

**WhatsApp did neither.**

## Separating the message from the payload

WhatsApp **splits the two**:

- The actual photo or video is **uploaded to media storage** as an **encrypted blob**.
- What travels through the **normal message pipeline** is a **small pointer**: effectively "**here's where to fetch this attachment, and here's the key to decrypt it**".
- A **thumbnail-sized preview** comes along, for **immediate display**.

That keeps the **latency-sensitive** messaging path **lightweight**, whatever the attachment size.

Media transfer happens on a **separate path**, optimized for **large, resumable** file transfer, not instant delivery.

## Encrypting media without breaking end-to-end guarantees

**Encrypt on the client.** Each media file is **encrypted on the sender's device**, with its **own randomly generated key**, **before upload**.

So the blob on WhatsApp's servers is **unreadable without that key**. **Servers store ciphertext, not content.**

**The key travels inside the encrypted message.** The **key itself** reaches the recipient the same way any other end-to-end encrypted content does: **inside the encrypted message envelope**.

So WhatsApp's infrastructure can **host and serve** the encrypted bytes at scale, **without ever holding the key** to decrypt them.

```text
Upload:   client encrypts media -> uploads ciphertext blob -> gets storage URL
Message:  client sends {url, decryption key, content hash} inside E2E envelope
Download: recipient fetches ciphertext -> decrypts locally using key from message
```

**Integrity checking.** A **cryptographic hash** of the encrypted content travels **alongside the key**.

The recipient's client can **verify** that what it downloaded matches **exactly** what was uploaded. That protects against **tampering or corruption** anywhere along the storage and delivery path, **without trusting the server**.

## Efficient distribution at global scale

Media blobs are **content-addressed** and **immutable** once uploaded.

So WhatsApp can use standard **caching** and **content-delivery** techniques for **popular** or frequently **re-shared** media.

**Deduplicated bytes, per-recipient access.** The same **forwarded video** landing in **many chats** doesn't need to be **re-uploaded** or **stored separately** for every recipient.

Each recipient **still needs a valid decryption key**, delivered through **their own encrypted message envelope**, to actually access the content.

**Two separate concerns:**

- **how the bytes move efficiently**,
- **who is cryptographically allowed to read them**.

Keeping these apart is what lets WhatsApp handle **enormous media volume**, without **compromising the encryption model**, or paying for **full duplication** on every share.

## How encrypted attachments go wrong

WhatsApp media is **encrypted on the client**, and fetched from a **blob store** via a **pointer in the message**.

**Media outages that look like chat outages.** A **CDN or store outage** that looks like "**chat is down**", while **text still works**. Or a key that **never arrives**, so the client **retries the blob forever**.

A mid-size version:

- **separate service levels** for **text** and **media**,
- **bounded retries**,
- a blob URL that **doesn't need the chat server** for every byte.

**Thumbnail and full asset disagree.** A **thumbnail encrypted under a different key** from the full asset, so **one succeeds and the other fails**.

Users **send the picture again**, and you **store it twice**. **Version the media keys with the message.**

**Large group fan-out.** **Fan-out of a video to a large group.**

- **Encrypt per recipient** naively, and you **multiply CPU and storage**.
- **Encrypt once with a group key**, and **membership change becomes a crypto event**.

**Know which one you're doing.**

**Expired blobs.** **Expiring blobs** the client **hasn't downloaded yet** create "**media not found**" after a **legal hold** or a **device restore**. **Document retention.**

**Keys in logs.** **Never log plaintext paths that include decryption keys.**

**Transfer details are product.** **Range requests**, **resumable downloads**, and **cellular versus Wi-Fi** policies are **product**, not polish.

**What you can use instead.** If you're not WhatsApp, the lesson worth borrowing is **S3**, plus **envelope encryption**, plus a **short-lived signed URL**.

**Media through the chat process.** **Don't** put media bytes through the **same Erlang process** that holds the **TCP connection for chat**. A **slow upload** will otherwise **stall messaging**.

## What to take away

- Don't force large payloads through a pipeline built for small, latency-sensitive messages. Separate the control message from the bulk data transfer.
- Encrypt large content on the client with a per-object key, and deliver that key through the channel you already trust, instead of building new trust infrastructure just for media.
- Content-address immutable blobs, so you can cache and deduplicate storage safely, without every consumer having to trust the same access path.
- Always give the receiving side a way to verify integrity (a hash) that doesn't depend on trusting the storage layer.
