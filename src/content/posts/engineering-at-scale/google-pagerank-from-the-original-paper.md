---
title: "PageRank: The Original Paper Behind Ranking the Web"
slug: "google-pagerank-from-the-original-paper"
description: "How Brin and Page turned the web into an eigenvector problem, what the damping factor is for, and which lessons still apply to ranking inside products."
publishedAt: "2026-07-30"
updatedAt: "2026-09-16"
category: "Google"
tags:
  - Engineering at Scale
  - Google
  - Search
  - Graphs
sources:
  - title: "The Anatomy of a Large-Scale Hypertextual Web Search Engine"
    author: "Sergey Brin and Lawrence Page"
    publisher: "WWW 1998 / Stanford"
    url: "http://infolab.stanford.edu/~backrub/google.html"
  - title: "The PageRank Citation Ranking: Bringing Order to the Web"
    author: "Lawrence Page, Sergey Brin, Rajeev Motwani, Terry Winograd"
    publisher: "Stanford Technical Report, 1999"
    url: "http://ilpubs.stanford.edu:8090/422/"
---

Before PageRank, search engines leaned heavily on **keyword frequency** and **paid placement**.

Brin and Page's late-1990s work treated **a link as a citation**: a page is important if important pages point at it.

That recursive definition turns out to be an **eigenvector** of a matrix built from the web's link graph. And a remarkably practical one, because they combined it with a crawler, an index, and a paper that also described the engineering of an early Google.

The formula people remember is the **damped random surfer**:

- With probability `d`, the surfer follows a random link off the current page.
- With probability `1-d`, they **jump** to a random page anywhere.

The jump (typically with `d ≈ 0.85`) isn't decoration. Without it, rank **leaks** into "dangling" pages that have no outgoing links, and the iteration may not converge to a single answer.

```text
PR(p) = (1-d)/N + d * sum( PR(q) / outbound(q) )  for q linking to p
```

## Why the paper still matters for ranking

Modern search uses hundreds of features, learned models and spam classifiers.

But the original paper is still the cleanest explanation of **using the graph as a prior**.

Recommendation systems that treat follows or citations as endorsements run a cousin of the same idea: personalized PageRank, SALSA, and others.

- If your "importance" score is **only clicks**, you can be bought.
- If it's **only graph structure**, you can be spammed with link farms.

Google's later history is the arms race between those two.

**They already cared about scale.** Even then, they had to iterate over a **sparse** graph that didn't fit a naive dense matrix.

That constraint (the web is large and sparse) is why power iteration and graph partitioning show up in every later graph-ranking system, including ones that never mention search.

## A worked example on a tiny graph

Three pages:

- **A** links to B and C.
- **B** links to C.
- **C** links to A.

With `d = 0.85` and a uniform teleport, **power iteration** from a uniform start converges in a handful of steps.

**C ends up with more rank than B**, because two pages point at it.

Now make C a **dangling node** by deleting its outgoing link. Its rank must be **redistributed**, usually through the teleport. Otherwise it leaks, and the vector no longer sums to one.

Write that dangling-node policy explicitly into a **unit test**, with a 3×3 matrix. That test will catch the production bug where a new content type has no outgoing links, and silently drains the walk.

**Personalized PageRank** is the same iteration, with the teleport concentrated on a **seed set** (the user's history, a topic page). That's the version recommendation systems actually ship, not the global "importance of the whole web" vector.

## What broke as they scaled

The 1998 "anatomy" paper and the 1999 PageRank technical report already knew the web was **sparse and hostile**.

What broke later wasn't the eigenvector idea. It was:

- **adversarial SEO**,
- **link farms**,
- the fact that a static graph prior **can't capture recency or query intent**.

**Power iteration at web scale is a systems problem**:

- partitioning the graph,
- handling dangling nodes,
- recomputing often enough that a new site isn't invisible for months.

Personalized PageRank and spam classifiers exist because **raw PageRank on the open web is gameable**.

**It can't run per query.** Query-time ranking can't run full PageRank for every request. The score is **precomputed** (or refreshed periodically), and it's one feature among hundreds.

Teams that "just implement PageRank" on a social graph discover teleport and damping bugs, dead-end components, and the need for a recompute schedule.

Brin and Page's **factory** (crawl, index, serve) was always the other half of the paper.

## How it goes wrong

**Link farms.** Dense cliques of low-quality pages, all pointing at one money page, inflate its graph score. Damping doesn't remove this. You need spam classifiers, **trust seeds**, or edge weights that aren't simply on or off.

**Dead ends and spider traps.** A group of pages the surfer can't leave (without the teleport) becomes a **rank sink**. The `1-d` jump is the theoretical fix. In practice, you also cap out-degree tricks, and drop known trap hosts at crawl time.

**A stale graph.** A weekly recompute on a social product whose follow graph changes hourly will rank yesterday's celebrity. Write down your target for lag.

**Using PageRank alone as the query score.** The original system combined it with text retrieval. A graph prior without text matching is just a popularity contest.

**Operational gotchas:**

- Power iteration needs a **consistent snapshot** of the crawl. Mixing edge files from two different days creates "impossible" scores.
- Store the graph as **sparse adjacency**, not a dense `N×N` matrix.
- Monitor the **fraction of dangling nodes** after each crawl. A sudden spike is a parser bug, not a ranking insight.

## What not to cargo-cult

Don't ship raw PageRank on a social graph and call it "the Google algorithm". **Personalization, recency and spam handling aren't optional** at product scale.

Do copy the discipline. Write down:

- the random walk,
- the teleport,
- the dangling-node policy,
- how often you recompute.

Ranking bugs are usually in those **policy choices**, not the linear algebra.

The anatomy paper is also a **systems** paper: crawling politely, storing the index, serving queries. Ranking without a crawl and an index is just a whiteboard.

Reading both Stanford reports together is the right dose of history: the formula, *and* the factory that made it a product.

## The same idea for a smaller team

- If you rank items using a citation or follow graph, a **damped random walk** is a decent prior.
- Fix dangling nodes, choose `d`, recompute on a schedule, and combine with recency.
- Don't ship raw PageRank as the only score.

For a catalogue of thousands of documents, a spreadsheet of in-degree plus editorial boosts may be enough, until someone starts farming links.

## Review checklist

- The damping factor, the dangling-node policy, and the recompute schedule are written down.
- The teleport is uniform or personalized **on purpose**, not an accidental leftover.
- There's a response to spam and link farms. The graph score is a prior, not the whole ranker.
- Iteration runs on a **frozen snapshot**, with a convergence check, not on a live, changing table.
