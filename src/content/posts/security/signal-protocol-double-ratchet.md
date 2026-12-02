---
title: "The Signal Protocol's Double Ratchet: Forward Secrecy as a State Machine"
slug: "signal-protocol-double-ratchet"
description: "DH ratchet plus symmetric ratchet: why stealing today's session key should not decrypt last month's messages, and what you must persist carefully."
publishedAt: "2026-08-23"
category: "Security"
tags:
  - Security
  - Cryptography
  - Messaging
  - Signal
sources:
  - title: "The Double Ratchet Algorithm"
    author: "Trevor Perrin and Moxie Marlinspike"
    publisher: "Signal"
    url: "https://signal.org/docs/specifications/doubleratchet/"
  - title: "The X3DH Key Agreement Protocol"
    author: "Moxie Marlinspike and Trevor Perrin"
    publisher: "Signal"
    url: "https://signal.org/docs/specifications/x3dh/"
---

Signal's message security isn't just "we use AES". It's a conversation key that changes after every message. The mechanism is called the **Double Ratchet**, designed by Trevor Perrin and Moxie Marlinspike, and it combines two ratchets:

- a **Diffie-Hellman ratchet**, which mixes in fresh secrets as the two people take turns sending;
- a **symmetric-key ratchet**, which steps a chain of keys forward with every single message.

The goal: if an attacker steals today's key, they still can't decrypt **past** messages. That's **forward secrecy**.

Messages that arrive late or out of order are handled by storing the keys for the skipped messages. That's also where memory use and deletion policy become very real concerns.

## Two ratchets, one conversation

After an initial handshake, called X3DH or something similar, both sides share a **root key**.

When Alice sends, she may attach a new Diffie-Hellman public value. Bob mixes it into the root key to create a new receiving chain, and Alice's sending chain moves on.

Every message also steps the **symmetric** chain: `chain_key → (message_key, next_chain_key)`. Each message key is used once. Like a ratchet that only turns one way, you can't go backwards without the previous chain key, and you delete that.

```text
root_key --DH--> new root, sending chain
message 1: mk1, chain advances
message 2: mk2, chain advances
```

The Diffie-Hellman ratchet also helps **future** messages recover after a compromise, as long as the attacker doesn't stay in the middle of the conversation. The spec calls this, optimistically, post-compromise security. It isn't magic against an attacker who still controls the device.

## Skipped keys and what's saved to disk

If Bob receives message 5 before messages 3 and 4, he has to work out and **store** the keys for 3 and 4, or give up on those messages. Those stored keys are as good as the plaintext of those messages.

That cuts both ways:

- A client that saves session state carelessly, in backups, logs or world-readable Android files, undoes the whole ratchet.
- A client that never deletes skipped keys keeps growing what an attacker could steal.

The spec discusses limits for this.

Implementing all of this yourself for a product's chat feature is how you end up shipping something "Signal-like" that isn't. Use a maintained library, such as libsignal or the platform's native APIs. Even then, you still own:

- identity key management;
- safety numbers, the way users verify each other;
- multiple devices per user, which needs extra protocols (Sesame, linked devices);
- the metadata on your server.

The ratchet doesn't hide **who** talks to **whom** on your always-on relay server.

## What not to bolt on

- Don't combine the ratchet with a server that can quietly swap in keys without users being able to see an identity check.
- Never reuse message keys.
- Don't log decrypted messages "for support".
- Don't assume the two-person ratchet scales to group chats. Groups need their own design, such as Sender Keys or newer group protocols; a 500-member room doesn't work automatically.

If you need encryption at rest for a database, this is the wrong paper. If you need asynchronous chat where people are rarely online at the same time, X3DH plus the Double Ratchet is exactly the right family.

Read the spec's key-derivation diagrams and its section on skipped messages. Then audit what your client actually saves to disk. Forward secrecy lives or dies in the `delete()` calls, not in the name of the cipher on the marketing page.
