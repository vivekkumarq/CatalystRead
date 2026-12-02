---
title: "WebAuthn and Passkeys: Phishing Resistance That Comes From Origin Binding"
slug: "webauthn-passkeys-phishing-resistant"
description: "Public-key credentials scoped to RP ID, user verification, and why a fake login page cannot replay a passkey assertion."
publishedAt: "2026-08-22"
category: "Security"
tags:
  - Security
  - WebAuthn
  - Passkeys
  - Authentication
sources:
  - title: "Web Authentication: An API for accessing Public Key Credentials"
    publisher: "W3C"
    url: "https://www.w3.org/TR/webauthn-3/"
  - title: "Passkeys"
    publisher: "FIDO Alliance"
    url: "https://fidoalliance.org/passkeys/"
---

You can type a password into `https://bank.example.evil` by mistake. You can't do that with a **passkey**.

WebAuthn credentials, which is what passkeys are, are created for one **relying party ID**, usually your registrable domain. When you log in, your authenticator signs a challenge together with the website address the browser says it's on. A phishing site on a different address either gets a signature the real server will reject, or the authenticator refuses to use the credential at all.

## Registering creates a key pair, not a shared secret

`navigator.credentials.create()` asks an authenticator to make a new key pair. That authenticator might be built into the device (iCloud Keychain, Google Password Manager, Windows Hello) or a physical security key.

- The **public key** and a credential id go to your server.
- The **private key** stays in the authenticator, or in the vendor's encrypted sync system.

At login, `navigator.credentials.get()` produces an **assertion**: a signature over the challenge, the website's origin, and some flags (whether the user was present, and whether they were verified). Your server checks it with the stored public key.

```text
register: challenge → authenticator → publicKey + credId stored server-side
login:    challenge → assertion(sig) → server verifies with publicKey
```

**User verification**, meaning a PIN or a fingerprint or face check, is a flag you ask for.

**Discoverable credentials** (also called resident keys) allow logging in without typing a username: the authenticator shows an account picker. Passkeys as most people know them are discoverable and often synced between devices. Syncing makes recovery easier, at the cost of some of the toughness of a key locked to one device. Device-bound keys, with attestation and enterprise policy, are a different product for high-security organisations.

## Server work people skip

- **Store** the credential id, public key, signature counter (if the authenticator reports one) and transports.
- **Reject counters that go backwards** when a device reports a counter. That's a sign the credential was cloned.
- **Allow several credentials per user,** so losing a phone doesn't lock someone out.
- **Design recovery carefully.** "Email me a new password" undoes all the phishing resistance. Recovery is the weak link, so treat it as a high-risk flow with extra checks.

**Attestation** can tell you which model of authenticator was used. Most consumer sites don't need to require it, though enterprises sometimes do. Attestation tells you about the device, not who the user is.

## Good UX is part of the security

If passkeys fail on every browser quirk, users fall back to SMS codes. Test autofill-style passkey prompts (conditional UI), cross-device logins via QR code and Bluetooth, and whether your relying party ID is `www` or the bare domain. Changing the relying party ID later is a migration, not a DNS tweak.

WebAuthn doesn't replace session security, CSRF defences or account-linking logic. What it replaces is the shared secret that phishing harvests. A "second factor" that's really a second password, like an SMS code, can still be phished; WebAuthn is in a different class altogether.

Read the ceremony diagrams in the WebAuthn Level 3 spec. Then build with a maintained library, and test passkey fallbacks across iOS, Android and desktop. Binding to the website's origin is the whole feature; everything else is your account recovery policy.
