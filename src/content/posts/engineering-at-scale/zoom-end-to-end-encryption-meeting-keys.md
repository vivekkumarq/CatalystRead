---
title: "Zoom's Meeting Keys: End-to-End Encryption When the Mixer Used to See Everything"
slug: "zoom-end-to-end-encryption-meeting-keys"
description: "How Zoom introduced true end-to-end meeting encryption by keeping media keys among clients instead of at the cloud mixer, and what that does to features."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Zoom"
tags:
  - Engineering at Scale
  - Zoom
  - Security
  - Encryption
sources:
  - title: "Zoom End-to-End Encryption Whitepaper"
    publisher: "Zoom"
    url: "https://explore.zoom.us/docs/doc/Zoom_Security_White_Paper.pdf"
  - title: "E2EE for Zoom Meetings"
    publisher: "Zoom"
    url: "https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0060088"
---

For years, "**Zoom is encrypted**" and "**Zoom can't see your video**" **weren't the same sentence**.

**Transport encryption** to Zoom's servers is **real and necessary**.

But it still leaves a world where the meeting infrastructure **can access plaintext media**, if it must:

- **mix** streams,
- **record**,
- **transcribe** in the cloud.

After a very public period of **scrutiny**, Zoom shipped an **end-to-end encryption (E2EE)** mode for meetings.

In it, the keys protecting audio and video are **generated and shared among participants**, **not** kept as a standing capability of the server.

**That's a product trade-off disguised as a checkbox.** Some cloud features **can't exist** if the cloud **can't read the stream**.

## Who generates the key

**The leader generates it.** In Zoom's E2EE design, the **meeting leader's client** plays a **central role** in **generating the key**.

Participants receive the meeting key through a path that **isn't** "the server invents it and hands it to everyone".

**Comparing security codes.** Clients can show a **security code**, so people can **compare** that they have **the same key**. It's an old **Signal-style** idea, applied to a **many-party** meeting.

**What the server still does.**

- The server still **authenticates users**, and **routes ciphertext**.
- It **shouldn't** be able to **decrypt the media** just by being **on the path**.

**Groups make it messier.** Group meetings are messier than a two-person chat. People **join late**, **leave**, and **rejoin**.

- A **new** participant needs the **current** key.
- A **departed** participant **shouldn't keep decrypting forever**. That implies **key rotation**.

**Rotation mid-meeting** is a **latency and glitch** problem. Everyone must **switch keys** without a **drop** users will **blame on Wi-Fi**.

**A leader crash** is a **leadership election problem, wearing a padlock**.

## Features that can't come along

Some features **collide** with E2EE:

- **cloud recording**,
- **phone dial-in**,
- some **live transcription**,
- **join-before-host**.

Zoom's **honest** engineering move was to **disable or change** those features in E2EE meetings, instead of **pretending** a cloud recorder can work **without a key**.

**Enterprises** that require **recording for compliance** **can't** turn on E2EE and keep the **same workflow**. That's **not a documentation footnote**. **It's the architecture.**

**A trust boundary at the client.** There's also a **trust boundary at the client**. E2EE **doesn't** save you from:

- a **compromised endpoint**,
- a participant who is **allowed in**.

It saves you from **one class** of **server-side access**.

**Participant identity** still depends on **Zoom's account system**, unless you **compare security codes** yourself.

## How meeting end-to-end encryption goes wrong

**Conflicting requirements.** A host **enables E2EE**, **invites a phone dial-in user**, and discovers the meeting **can't satisfy both**.

**Silent downgrade.** A client that **falls back to transport-only encryption** on an **old version**, while the UI **still says "encrypted"**.

That's how you get a **mixed-mode** meeting, with a **false sense** of the threat model.

A mid-size version: make the **security level visible**, and **block mixed modes**, or **clearly mark** them.

**Codes nobody checks.** **Security codes nobody checks are theatre.**

- If you use E2EE because of a **real adversary**, **teach people** to compare codes **out of band**.
- If you **don't** have one, maybe you wanted **TLS and access control**, not E2EE.

**Leader on a sleeping laptop.** **Leader key custody** on a laptop that **sleeps** will **stall joins**. **Define what happens** when the leader is gone.

**Metadata still leaks.** **Logs** with enough **metadata to reconstruct attendance** are still a **privacy surface**, even when the media is opaque.

**Don't** log **joining IP plus exact timestamps** into an open warehouse, and call the meeting E2EE as if that were the whole story.

**Regulated customers.** **Test recording-disabled behaviour with your legal team**, **before** a regulated customer enables the flag in a meeting that "**always records**".

## What to take away

- Separate "encrypted in transit to our servers" from "our servers can't decrypt", and name them differently in the product.
- Disable cloud features that need plaintext, instead of smuggling a server key into "E2EE".
- Rotate group keys when membership changes, and design for the glitch, not just the cryptography.
- Show a comparable security code. Without it, users can't detect someone in the middle.
