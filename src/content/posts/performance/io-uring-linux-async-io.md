---
title: "io_uring: Linux Async I/O Without a Thread per Operation"
slug: "io-uring-linux-async-io"
description: "Submission and completion rings, SQPOLL, and when io_uring beats epoll plus worker threads, plus the security history you should patch."
publishedAt: "2026-08-19"
category: "Performance"
tags:
  - Performance
  - Linux
  - I/O
  - Kernel
sources:
  - title: "Efficient IO with io_uring"
    author: "Jens Axboe"
    publisher: "kernel.dk"
    url: "https://kernel.dk/io_uring.pdf"
  - title: "io_uring man pages"
    publisher: "Linux"
    url: "https://man7.org/linux/man-pages/man7/io_uring.7.html"
---

**io_uring**, designed by Jens Axboe, is a fast way for programs to do I/O on Linux. It's a pair of **ring buffers in shared memory** between your program and the kernel:

- you put requests in the **submission queue** (SQEs), for reads, writes, accepts, timeouts and more;
- the kernel puts results in the **completion queue** (CQEs).

One system call (`io_uring_enter`) can collect many completions at once.

Compared with `epoll` plus a thread pool doing blocking reads, you avoid handing work between threads. Compared with the old POSIX AIO, it actually works for both files and sockets in one model. Think of it as a restaurant where you drop order slips into one tray and pick finished dishes from another, instead of a waiter walking every single order back and forth.

## The rings

You map both queues into memory. To submit work, you fill in an SQE with an `opcode`, a file descriptor and a buffer, then advance the queue's tail. When it's done, a completion appears with a result code.

Two features make it faster still:

- **Registered buffers and files** skip per-I/O bookkeeping.
- **SQPOLL** runs a kernel thread that watches the submission queue, so in the hottest path you can submit without any system call at all. It costs a dedicated CPU core and widens the attack surface, so most servers should start without it.

```text
user: SQE read fd 7 buf A → ring
kernel: DMA / filesystem → CQE res=4096
user: process CQE, recycle buffer
```

**Buffer lifetimes are your responsibility.** If a read completes into a buffer you've already reused for something else, you have memory corruption. Libraries like liburing help. In languages without a mature wrapper, don't casually reimplement the rings yourself.

## When it wins

io_uring shines with:

- very high numbers of small I/O operations;
- lots of sockets;
- fast NVMe drives.

But your runtime has to use it. Node and Java won't benefit until the runtime itself does; Netty, recent JDKs and some HTTP servers have io_uring paths. A Spring app on Tomcat making blocking JDBC calls won't get any benefit from flipping a sysctl.

For file I/O, buffered versus `O_DIRECT` still matters. And io_uring is no substitute for a missing database index.

## Security and kernel versions

io_uring has had a series of security vulnerabilities, and some organisations disable it with a sysctl or seccomp. In production:

- run a current kernel;
- limit the allowed operations if you sandbox;
- never give untrusted users access to the ring's file descriptor.

On some security policies, even creating a ring requires specific privileges.

Read Axboe's design paper, and `man io_uring` for the operations. Then compare io_uring with `epoll` on **your** system-call profile. If `read` doesn't show up in your profile, you needed a different optimisation. If it does, and you control the runtime, io_uring is the current Linux answer.
