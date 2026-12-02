---
title: "Batch vs. Streaming Feature Computation"
slug: "batch-vs-streaming-feature-computation"
description: "How to decide when features need real-time streaming computation versus a scheduled batch job, and how to keep the two consistent with each other."
publishedAt: "2026-05-11"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Data Engineering
  - Feature Engineering
---

A **feature** is an input value a model uses to make a prediction. Every feature in a production ML system has a **freshness requirement**, whether or not anyone wrote it down.

- "Customer lifetime value" can be a day old, and nobody will notice.
- "Number of failed login attempts in the last 5 minutes" being a day old makes your fraud model useless.

Choosing between **batch** and **streaming** computation is really about matching the engineering cost to that freshness requirement, not picking whichever is more fashionable.

## Batch: the right default until proven otherwise

Batch computation runs on a schedule, hourly or daily, over data that has built up. It usually runs in a data warehouse or a Spark job, and writes the results to a **feature store**, which the serving system reads from.

It's simpler to build, easier to debug (you can rerun a batch job and inspect what it produced along the way), and cheaper to run, because you aren't paying for infrastructure that's always on.

```python
# Simplified daily batch feature job
def compute_daily_features(spark, date):
    transactions = spark.read.parquet(f"s3://data/transactions/{date}")
    features = (
        transactions
        .groupBy("customer_id")
        .agg(
            F.avg("amount").alias("avg_amount_30d"),
            F.count("*").alias("txn_count_30d"),
        )
    )
    features.write.mode("overwrite").parquet(f"s3://features/{date}")
```

The thing to watch for: a batch job that runs at 2 a.m. means every feature it produces is hours old by the time it's used for an 8 a.m. prediction. And if the job fails, you're serving yesterday's numbers, maybe without anyone noticing.

## Streaming: only when freshness demands it

Streaming computation processes events as they arrive, through Kafka, Kinesis, or a stream processor like Flink. It updates feature values continuously, usually storing them in a fast key-value store like Redis for the serving system to read at prediction time.

```python
# Simplified stream processor pseudocode
def on_event(event, state_store):
    key = event["customer_id"]
    window = state_store.get(key, default=RollingWindow(minutes=5))
    window.add(event)
    state_store.set(key, window)
    return {"failed_logins_5min": window.count()}
```

This gives you real-time freshness, at a real engineering cost. You now have to:

- run stateful stream-processing infrastructure,
- handle events that arrive late or out of order,
- reason about time windows in ways a daily batch job never needs.

Use it when a feature's value really changes meaningfully within the delay a batch job would add. Examples: fraud signals, real-time bidding, and anything where "5 minutes ago" and "now" are meaningfully different.

## The trap: computing the same feature two different ways

The most damaging mistake here isn't choosing the wrong approach. It's implementing the same feature **twice**: once in a batch job for training data, and once in a streaming job for serving.

The two versions end up with subtly different windows, null handling or aggregation. The model trains on one definition of "average transaction amount over 30 days" and serves with a slightly different one. This is called **training-serving skew**. Nobody notices until performance drops, in a way that doesn't show up in offline evaluation.

| Approach | Latency | Engineering cost | Best for |
|---|---|---|---|
| Batch | Minutes to a day | Low | Slow-changing features (CLV, tenure, historical aggregates) |
| Streaming | Sub-second to seconds | High | Fast-changing, time-critical signals (fraud, real-time recs) |
| Batch with on-demand recompute | Seconds | Medium | A middle ground: compute at request time from recent raw data |

## The architecture that avoids skew

The lasting fix is **one shared feature definition**, written once, that both pipelines run.

Frameworks like Feast, or feature-store platforms, let you write the transformation logic once and compile it into both a batch job and a streaming job. That's much safer than hand-writing the same logic twice, in different languages or frameworks.

If your team can't invest in that yet, the minimum fallback is a **shared test suite**: run both implementations on the same sample events, and assert that they produce identical output. It's cheap insurance against a bug that could otherwise hide for months.

## A real way this goes wrong

Training uses batch features from the day before. Serving uses a stream that includes a click which is almost the label itself. Offline AUC is 0.94, and in production the model is no better than chance. Then the stream falls behind, fills in zeros, and scores collapse.

The root causes are skew and freshness. Share pipelines between training and serving, ban features that sit right next to the future, and give the stream a service-level objective.

## When each is the wrong tool

- A streaming feature platform is overkill if you only make decisions once a day.
- Batch point-in-time features are wrong if you've promised sub-second features you don't actually compute.

Decide how often you need to make decisions first. And where a mistake could cost a user money or access, don't let it ride on defaults: add checks in CI, and refuse silent fallbacks that only look like success.
