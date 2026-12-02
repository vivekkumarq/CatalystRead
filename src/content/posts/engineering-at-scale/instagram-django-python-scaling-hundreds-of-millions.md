---
title: "Scaling Django and Python to Hundreds of Millions of Users"
slug: "instagram-django-python-scaling-hundreds-of-millions"
description: "How Instagram kept a synchronous Django monolith running as its user base exploded from zero to hundreds of millions of accounts."
publishedAt: "2025-05-14"
updatedAt: "2026-09-16"
category: "Instagram"
tags:
  - Engineering at Scale
  - Instagram
  - Django
  - Python
  - PostgreSQL
sources:
  - title: "What Powers Instagram: Hundreds of Instances, Dozens of Technologies"
    author: "Mike Krieger"
    publisher: "Instagram Engineering"
    url: "https://instagram-engineering.com"
---

When Instagram launched in October 2010, it ran on a **single Amazon EC2 instance**, with:

- a **Django** application server,
- a **PostgreSQL** database,
- a handful of **Python** processes gluing the pieces together.

Eighteen months later, it had **tens of millions** of users. Within a few years, it crossed **hundreds of millions**.

All while the core application stayed what it had always been: a **Python and Django monolith**.

The engineering story isn't about replacing Django with something more exotic. It's about **how far disciplined operational engineering can stretch a conventional web stack**, before you need to reach for anything else.

## Stay synchronous, stay simple

Instagram's founding engineers made a deliberate bet:

- keep the **request path simple and synchronous**,
- spend engineering effort on the **infrastructure underneath**, not rewriting the application layer.

**Django's** straightforward, batteries-included design meant new features shipped fast. **Python's** readability meant a tiny team could reason about the whole codebase at once.

Instead of splitting into services early, Instagram scaled the **monolith horizontally**: many identical Django/Nginx/Gunicorn stacks behind load balancers, all sharing a common data tier.

**The trade-off was CPU efficiency.**

- Python's interpreter overhead is real.
- A synchronous WSGI stack burns more machine resources per request than an async or compiled alternative.

Instagram treated that as an **operations problem to solve**, not a reason to rewrite:

- **profiling** hot code paths,
- **caching** aggressively,
- **optimizing the interpreter** itself in the few places where overhead genuinely mattered,

instead of moving the whole stack to a different language.

## Pushing state out of the app tier

To keep the Django tier **stateless** and horizontally scalable, everything else moved into specialized backing stores:

- **PostgreSQL** for durable relational data,
- **Memcached** for read-through caching,
- **Redis** for structures (like sorted sets) that needed high-throughput operations the Django ORM wasn't built for.

That let the team **scale each layer independently**:

- more **web workers** when CPU was the bottleneck,
- more **database shards** when I/O was the bottleneck,
- more **cache** when read amplification was the bottleneck.

## Operational discipline over rewrites

A small team couldn't afford to rebuild the stack every time growth strained it. So the emphasis fell on **observability and automation**:

- consistent deployment tooling,
- careful capacity planning,
- dashboards that made it obvious which layer was closest to falling over.

That discipline is why Instagram could grow by orders of magnitude **without a "big rewrite" story**.

The architecture changed **incrementally, one bottleneck at a time**, while the core application stayed recognizably the same Django project the engineers started with.

## What broke as they scaled

Instagram's early engineering talks (Mike Krieger's, and later Instagram engineering posts) are blunt:

- They kept Django, synchronous Python, and a relatively simple stack.
- They pushed complexity into Postgres, memcached, Redis, and later Cassandra-style stores for the feed.

**At hundreds of millions of users**, the first thing to break wasn't "we need to rewrite in Go". It was the **database and cache**:

- connection counts,
- **cache stampedes**,
- the infamous **feed fan-out versus fan-in** trade-off.

**CPU bound by Python's GIL** showed up in photo processing and certain endpoints. They moved that work **off the web processes**, instead of abandoning Django for the request path.

**Staying synchronous has a cost.** A slow memcache, or a locked row, blocks a worker. The scaling discipline is:

- **aggressive timeouts**,
- **lots of cheap web workers**,
- **not doing work in the request** that can be queued.

Instagram's culture of "boring technology" only works if the data tier is aggressively tuned and sharded. A Django monolith that also runs heavy analytics in-process won't repeat their result.

**Operations kept evolving.** As the fleet grew, the operational themes were the Python 3 migration, uWSGI/Gunicorn worker maths, and memory use from pre-forking.

## The same idea for a smaller team

- **Django + Postgres + Redis** will take you further than a microservice diagram.
- **Cache** the feed.
- **Queue** image processing.
- Add **read replicas**.
- **Shard** when a single primary is the cause of incidents.
- Rewrite an endpoint in another language **only after proving** the web workers are CPU-bound on that path.

Keep the app synchronous, and keep requests short.

## What to take away

- Don't assume a popular, "boring" framework can't scale. Most early scaling limits are in the data tier, not the request handler.
- Keep application servers stateless, so you can scale them horizontally without coordination.
- Profile before rewriting. A handful of hot functions in a slow language often matter more than the language itself.
- Invest in deployment and monitoring tooling early. It lets a small team support a system many times its size.
- Solve one bottleneck layer at a time, instead of reaching for a full architectural rewrite.
