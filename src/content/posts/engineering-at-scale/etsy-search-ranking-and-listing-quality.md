---
title: "Ranking a Marketplace: Etsy's Search Between Relevance, Quality, and Fairness to Sellers"
slug: "etsy-search-ranking-and-listing-quality"
description: "How Etsy ranked listings so buyers could find a handmade needle in a haystack without letting spam and keyword stuffing define the marketplace."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Etsy"
tags:
  - Engineering at Scale
  - Etsy
  - Search
  - Machine Learning
sources:
  - title: "Code as Craft"
    publisher: "Etsy"
    url: "https://www.codeascraft.com"
  - title: "Search ranking at Etsy"
    publisher: "Etsy"
    url: "https://www.codeascraft.com/blog"
---

Etsy search isn't a web-crawler problem.

The documents are **listings that sellers wrote, photographed and priced**. The index *is* the marketplace.

- If ranking only maximizes click-through, you get cheap jewellery with keyword-stuffed titles.
- If ranking only maximizes "handmade purity", you get a cathedral nobody can shop in.

Etsy's search engineering, told over years of Code as Craft posts, has been a **negotiation** between:

- lexical retrieval (matching words),
- learned ranking,
- listing-quality signals,
- the economics of a two-sided market.

## Retrieval is still a pile of tokens

Etsy has long relied on **inverted indexes** (Solr, and later Elasticsearch-style stacks, in various generations). Buyers type "wool cat bed", and expect those words to matter.

**Query understanding** has to deal with misspellings, materials, and sellers who invent their own adjectives.

**Filters** (price, location, ships-to) aren't afterthoughts. They're conditions that must stay **correct** while the ranker reorders everything else.

**Text alone is a spam magnet.** So **listing-quality models** look at:

- photos,
- completeness,
- reviews,
- how recently the shop was active,
- policy violations.

Those signals have to be cheap enough to compute at **index time**, or fast enough at **query time**. A quality score from a batch job last week will miss the shop that was suspended this morning.

## Learning to rank, without wrecking the long tail

Etsy has discussed **machine-learned ranking**, using features about the query, the listing, the shop and the buyer.

Marketplaces have a **cold-start** problem that Google's web search doesn't:

- A new listing has no click history.
- If ranking requires proof of engagement, **new makers get buried**.
- If ranking boosts newness too hard, **shops that consistently deliver get buried**.

The ranker is really a **policy for who gets oxygen**.

**Personalization** and **taxonomies** (Etsy's categories) add more dimensions. A buyer who always clicks vintage furniture shouldn't see the same global "popular" list as a buyer hunting craft supplies.

But personalization that's too aggressive makes the marketplace feel **smaller** than it is.

That's why there's both offline evaluation (NDCG on human judgements) and online experiments. Search quality isn't one number. A metric that rises while refunds also rise means a bad ranker.

## How marketplace ranking goes wrong

**Training on the game.** You optimize for purchase rate, while sellers game their titles with every synonym they can paste. Then you train your model on the game.

The fix:

- independent quality classifiers,
- policy enforcement inside the index,
- a human evaluation set that includes **long-tail** queries, not just the popular head terms.

**Filters that disagree with reality.** Filters that disagree with reality (showing "in stock" listings that aren't) destroy trust faster than a slightly worse ordering of good items. Inventory and shipping promises must be as **fresh** as search itself.

**Replica lag during a sale.** A replica index that lags during a sale, so buyers find ghosts. Rebuilds and incremental updates need their own service levels.

**No diversity.** Twenty near-duplicate listings from one shop on the first page is a ranking bug that looks like a catalogue bug. Put **shop-concentration caps** into the final blend.

**Dropping lexical search for embeddings.** If you've moved to embeddings, still keep a **lexical path**, for exact, SKU-like queries, and for the day the nearest-neighbour index is wrong.

**No ranking explanations.** Log a ranking explanation for a sample of queries. Otherwise you can't answer a seller who asks why they vanished. Trust in the market is part of the product.

## What to take away

- Combine lexical retrieval with quality signals that are hard to fake, or your index becomes a spam contest.
- Design cold start so new listings can breathe, without letting them drown shops that have proven themselves.
- Keep filters and inventory on a freshness target as tight as the ranker's.
- Evaluate with long-tail queries, and outcomes for sellers too, not just conversion on popular terms.
