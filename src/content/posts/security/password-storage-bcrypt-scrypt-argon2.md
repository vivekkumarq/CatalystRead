---
title: "Password Storage: bcrypt, scrypt, Argon2, and Why Plain Hashing Fails"
slug: "password-storage-bcrypt-scrypt-argon2"
description: "Why fast general-purpose hashes like SHA-256 are unsafe for passwords, and how bcrypt, scrypt, and Argon2 defend against modern offline cracking hardware."
publishedAt: "2025-10-08"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Authentication
  - Application Security
  - Backend Engineering
---

"We hash the passwords" isn't, on its own, much of a security claim. The algorithm behind that hash decides whether a stolen database is a minor incident or a disaster, and the gap between the right and wrong choice is huge: many orders of magnitude more work for an attacker.

```flow
{
 "title": "Why passwords get a slow hash",
 "metrics": [
  "Guesses / second"
 ],
 "nodes": {
  "u": "👩 Signup@0,50",
  "hash": "🧮 Argon2 + salt@45,50",
  "db": "🗄️ users table@95,12",
  "atk": "🦹 Attacker@95,88"
 },
 "steps": [
  {
   "t": "Never store the password",
   "s": "On signup, add a random **salt** and run the password through a deliberately slow hash. Store only the result and the salt.",
   "go": [
    [
     "u>hash: password"
    ],
    [
     "hash>db: salt + hash"
    ]
   ]
  },
  {
   "t": "The database leaks",
   "tag": "problem",
   "s": "Attackers steal the table and start guessing passwords offline.",
   "go": [
    [
     "db>atk!: dump"
    ]
   ]
  },
  {
   "t": "Fast hash: fast cracking",
   "tag": "problem",
   "s": "With plain SHA-256 a GPU tries billions of guesses a second. Common passwords fall in minutes.",
   "m": {
    "Guesses / second": "!10 billion"
   }
  },
  {
   "t": "Slow hash: slow cracking",
   "tag": "fix",
   "s": "Argon2 or bcrypt make each guess cost real time and memory. Salts stop one guess working against every user at once.",
   "m": {
    "Guesses / second": "+~1,000"
   },
   "k": "Login checks one password; attackers need billions. A slow hash hurts only them."
  }
 ]
}
```

## Why SHA-256 and MD5 are the wrong tool

General-purpose hash functions like SHA-256 are designed to be **fast**. Their usual job is checking file integrity or building other cryptography, where speed is a feature.

For passwords, that speed is a liability. An attacker who steals a table of fast hashes can try an enormous number of guesses per second on ordinary graphics cards. A single modern GPU can compute billions of SHA-256 hashes a second, so cracking a database of fast hashes takes hours for anything but the longest, most random passwords.

A **salt** helps a bit: it's a random value stored with each hash. It stops attackers using pre-computed tables (rainbow tables) and makes sure two users with the same password get different hashes. But it does nothing to slow down an attacker guessing one password at a time. Only a slow hash does that.

## Hash functions built for passwords

Bcrypt, scrypt and Argon2 are slow on purpose, and the last two also deliberately use a lot of memory.

- **Bcrypt** has a cost setting that controls how much internal work each hash takes. It has been battle-tested since 1999 with no fundamental breaks, which is a meaningful record in cryptography. Its weakness compared with newer options is that it isn't **memory-hard**, so it's a little easier to crack in parallel on custom hardware.
- **Scrypt** introduced memory-hardness: each hash needs a set amount of RAM. That makes cheap, massively parallel cracking hardware much harder to build, because GPUs and custom chips have far less memory per core than a normal CPU.
- **Argon2**, winner of the 2015 Password Hashing Competition, refined this further. Its **Argon2id** variant, which resists both GPU attacks and side-channel attacks, is OWASP's current recommendation for new applications.

```python
# Argon2id via the argon2-cffi library
from argon2 import PasswordHasher

ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)
hashed = ph.hash("user-supplied-password")

try:
    ph.verify(hashed, "user-supplied-password")
except Exception:
    # verification failed
    pass
```

## Choosing and tuning the settings

The right settings depend on your server's CPU and memory. Aim for roughly **250 to 500 ms per hash** on your actual production hardware: slow enough to really hurt an attacker, quick enough that real users don't notice at login.

Re-check these settings every so often. Hardware keeps getting faster, and a cost that was suitably slow three years ago may be cheap today. Most password libraries can tell you when a stored hash used old settings, so you can quietly re-hash a user's password with the new settings the next time they log in successfully.

## Easy mistakes to make anyway

- **Truncation.** Never cut passwords short before hashing. Some bcrypt implementations silently ignore everything after 72 bytes, so check your specific library rather than assuming.
- **Home-made schemes.** Never build your own from a fast hash, a manual salt and a loop. The ways naive repeated hashing fails are well documented, and a purpose-built algorithm already gets them right.
- **Forgetting what it protects against.** Password hashing only protects a **stolen database**. It does nothing against credential stuffing, weak or reused passwords, or a compromised device. Use it alongside rate limiting, checks against breached-password lists, and multi-factor authentication, not instead of them.

## A real way this goes wrong

One team uses MD5 "with a salt" in application code. Another uses bcrypt with a cost of 4, or feeds it a secret longer than 72 bytes and silently loses the extra entropy. A third stores the **pepper**, a secret added to every password, in the same database it's meant to protect.

The fix: use a modern password hashing function with a tuned cost, hash the full password with a unique salt, and keep any pepper in a key management service (KMS).

## When it's the wrong tool

If you could use passkeys or single sign-on instead, do that, and store passwords only when you must. And don't hash API keys the way you hash passwords if you need to look them up quickly; use HMAC, or a table of hashes designed for fast lookup.
