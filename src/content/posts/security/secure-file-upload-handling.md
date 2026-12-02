---
title: "Secure File Upload Handling"
slug: "secure-file-upload-handling"
description: "A defense-in-depth checklist for handling user-uploaded files safely, covering validation, storage, serving, and the mistakes that lead to real compromises."
publishedAt: "2026-06-30"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - Application Security
  - Backend Engineering
  - Web Development
---

File uploads carry far more risk than their simple look suggests. You're letting a stranger put any bytes they like onto your infrastructure, and then, often, getting your server or another user's browser to do something with those bytes.

Getting it right means treating each stage as its own decision: **accepting** the file, **storing** it, and **serving** it back. One gap in any of them can undo all the care taken in the others.

## Check the content, not the name

Trusting a file's extension or its `Content-Type` header means trusting the client, and the client is exactly who you can't trust here. Both can be set to anything, whatever the file really contains.

Check the actual bytes instead. Compare the file's **magic bytes** (the signature at the start of the file) with the expected format. Better still, use a library that fully parses the file to confirm it really is a valid file of that type, not just something that looks similar at first glance.

```python
import magic  # python-magic, wraps libmagic

def validate_upload(file_bytes, allowed_types):
    detected_type = magic.from_buffer(file_bytes, mime=True)
    if detected_type not in allowed_types:
        raise ValueError(f"Rejected: detected type {detected_type}")
    return detected_type
```

Use a strict **allow-list** of accepted types, not a block-list of rejected ones. A block-list has to predict every dangerous format in advance; an allow-list only has to name what the feature actually needs.

Also set a firm **maximum size** before any processing starts. An unlimited upload is an easy way to exhaust your disk, memory or processing time.

## Store files where they can't hurt you

**Never store uploads inside the web root**, or anywhere your server might run code from. That one decision removes a whole class of attack, where an uploaded file gets treated as a script and executed by the server.

**Give every file a new random name** instead of keeping the user's original one. That also blocks path-traversal tricks hidden in crafted filenames (like `../../etc/passwd`) and stops two users' identically named files from colliding.

Object storage, like S3 or an equivalent, kept completely outside the app server's execution path, is usually a safer default than the app server's own disk. It separates "a file exists" from "a file can be run" by design.

## Serving files back safely

When you send a file back to users:

- **Set `Content-Type` yourself**, based on the type you validated, never on anything the client sent.
- **Add `X-Content-Type-Options: nosniff`**, so the browser can't override your declared type by guessing from the content.
- **Watch for file types that can contain active content.** SVG is the classic case: it looks like a harmless image format but can contain scripts. Serve such files with `Content-Disposition: attachment` to force a download instead of displaying them, or better, strip out active content during processing before it's ever stored.

It's also worth serving user uploads from a **separate domain or subdomain** from your main app. If something malicious does slip through, it's cut off from your main site's cookies and session, which limits what an attack through that path can reach.

## Scan, but don't rely on scanning

Scanning uploads for malware is a reasonable extra layer, especially for files shared with other users or downloaded widely. But it must never be your only defence. Scanners miss new payloads by design, and "nothing detected" isn't proof of safety.

Treat every control here (content checking, isolated storage, correct serving headers, scanning) as one layer in a stack. No single one failing should be enough to compromise the system.

## A real way this goes wrong

An app keeps users' filenames and serves files as `image/jpeg` because of their extension. Someone uploads a **polyglot** file that's valid both as an image and as HTML, and it runs in other users' browsers. There's no size limit. Malware scanning is skipped. And images are processed with an ImageMagick version that has a known vulnerability.

The underlying mistake is trusting the client. Use random keys, a separate domain, `nosniff`, size limits, and a processing pipeline you keep patched.

## Don't build more than you need

If a signed S3 upload plus a virus-scanning function already exists, don't build a custom upload stack. Never store uploads in the web root. Don't build a CDN for three internal PDFs. Whatever you build, keep a hard boundary between uploaded files and your main site.
