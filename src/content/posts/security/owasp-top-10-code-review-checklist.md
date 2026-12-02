---
title: "The OWASP Top 10 as a Code Review Checklist"
slug: "owasp-top-10-code-review-checklist"
description: "A practical translation of the OWASP Top 10 into concrete questions you can ask during pull request review, not just categories to memorize."
publishedAt: "2024-08-05"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Code Review
  - OWASP
  - Web Security
---

Most engineers can list the OWASP Top 10 categories from memory, the standard list of the most common web security risks, but struggle to use them in a real pull request review. "Broken Access Control" and "Cryptographic Failures" are handy for a training deck. They don't tell you what to write in a review comment when someone adds a new endpoint.

The gap between knowing the list and using it is where most vulnerabilities slip through. Here's the Top 10 rewritten as questions you can actually ask while reading a diff.

## Turning categories into questions

**Broken access control:** does this endpoint check that the user **owns** the resource, or only that they're **logged in**?

A huge share of real access-control bugs are exactly that swap: checking "is this a valid session?" instead of "is this session allowed to touch this particular record?". Look for ids taken straight from the URL or request body and used in a query without an ownership filter. If changing `/orders/123` to `/orders/124` shows someone else's order, that's this bug.

**Injection:** does any user input reach a query, shell command or template without going through a parameterised API? Search for string concatenation near anything that looks like `query`, `exec` or `render`.

```python
# Red flag during review
cursor.execute(f"SELECT * FROM orders WHERE user_id = {user_id}")

# What it should look like
cursor.execute("SELECT * FROM orders WHERE user_id = %s", (user_id,))
```

**Cryptographic failures:** is anything sensitive stored or sent without encryption? Is the encryption a standard library's default, not something hand-rolled? And specifically, are passwords hashed with a slow, purpose-built algorithm rather than a general-purpose hash?

**Security misconfiguration:** does this change ship a debug flag, an overly open CORS policy, or a default password that was fine for local development but is now heading to production?

## Where reviewers get lazy

The categories reviewers skip most are the ones that need you to read **intent** rather than syntax.

**Insecure design** and **security logging failures** don't appear as an obviously wrong line. They appear as something **missing**. Nobody flags a missing audit log entry, because there's nothing to point at. The fix is to put it on the checklist: for any endpoint that changes permissions, money or account state, is there a log entry recording who did it and when?

**Vulnerable and outdated components** is skipped because it isn't visible in the main diff at all. It's a lockfile change three files down that nobody scrolls to. Give every dependency version bump a 30-second look at its changelog for security fixes, not a rubber stamp.

## Building it into your process

A checklist only works if it's short enough to use. Running the full Top 10 against every one-line change guarantees the checklist gets ignored. Instead, tie a few specific questions to specific kinds of change:

- **New endpoint or route:** ask the access control question and the input validation question.
- **Query or template change:** ask the injection question.
- **New dependency or version bump:** ask the supply chain question.
- **Login, session or token code touched:** ask the cryptography and session management questions.

Put this mapping in your PR template as a short comment block, not a separate document nobody opens. The goal isn't to turn reviewers into OWASP experts. It's to make sure the five or six questions that catch most real bugs get asked automatically, every time, without anyone needing to remember a training session from six months ago.

## A real way this goes wrong

A reviewer ticks every OWASP box but misses a business-logic bug that lets customers get refunded twice. SSRF is on the list, but the reviewer only searches for the string `http://`. The Top 10 turns into a ritual.

The underlying mistake is a checklist without your app's own threat model. Use OWASP as prompts, then follow how data flows through the parts that handle money and identity.

## What a checklist can't do

A Top 10 checklist won't review your cryptographic design, and it isn't a penetration test. Don't block a PR over a missing header while letting concatenated SQL through. Use the list as a memory aid, not a score.
