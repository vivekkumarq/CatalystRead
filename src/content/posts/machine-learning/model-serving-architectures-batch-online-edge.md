---
title: "Model Serving Architectures: Batch, Online, and Edge"
slug: "model-serving-architectures-batch-online-edge"
description: "A comparison of the three main ways to serve ML predictions in production, and how to pick the right one based on latency and data freshness needs."
publishedAt: "2026-06-04"
updatedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - MLOps
  - Model Serving
  - Python
---

The same trained model can be deployed in three structurally different ways. Picking the wrong one is a common cause of unnecessary infrastructure cost, or worse, a latency requirement that quietly can't be met.

The decision comes down to two questions:

1. How fresh does the prediction need to be?
2. Where does the computation need to happen?

## Batch inference: precompute everything, then look it up

**Batch inference** runs the model over a large set of inputs on a schedule, and writes the predictions to a fast lookup store. Serving then becomes a simple key-value read, not a live model call.

It's the right choice whenever predictions don't depend on information that only exists at request time. Examples: a churn score recomputed nightly, or product recommendations refreshed every few hours.

```python
def run_batch_inference(model, customer_ids, feature_store, prediction_store):
    features = feature_store.get_batch(customer_ids)
    predictions = model.predict(features)
    prediction_store.write_batch(dict(zip(customer_ids, predictions)))
```

**The appeal is operational simplicity.** There's no model-serving infrastructure in the request path at all, no latency target on the model itself, and you can throw as much compute at the batch job as you like without touching user-facing systems.

**The cost is staleness.** Predictions are only as fresh as the last batch run. That rules it out for anything that needs to react to what a user just did.

## Online inference: compute on request, with a real latency budget

**Online serving** runs the model as part of the request itself, usually behind a REST or gRPC endpoint. You need it when the prediction depends on real-time context: search ranking for the query just typed, or fraud scoring for a transaction happening right now.

```python
from fastapi import FastAPI
import numpy as np

app = FastAPI()
model = load_model("model_v14.onnx")

@app.post("/predict")
def predict(features: dict):
    x = np.array([features[k] for k in FEATURE_ORDER]).reshape(1, -1)
    score = model.run(None, {"input": x.astype(np.float32)})[0]
    return {"score": float(score[0])}
```

Online serving forces you to engineer for latency. Model loading time, feature-fetching time, network hops and the model's own inference time all add up on the critical path of a user's request.

Batching requests, quantizing the model and caching popular features become real engineering concerns here, in a way they simply aren't for batch inference.

## Edge inference: the model runs on the device

**Edge deployment** ships the model itself to run on the device (a phone, a browser, an IoT sensor) instead of calling a server at all. It's the right call when:

- the network is slow or unreliable, for example in an app that must work offline,
- privacy rules mean raw data shouldn't leave the device,
- a round trip to a server would be too slow however fast your server is, for example real-time camera effects.

The trade-off: the device's compute, memory and battery tightly limit the model. That usually means aggressive quantization, pruning, or a smaller architecture chosen for the device rather than for accuracy alone.

## Comparing the three

| Approach | Latency to prediction | Freshness of inputs | Infra complexity |
|---|---|---|---|
| Batch | Instant (precomputed lookup) | Stale by batch interval | Low |
| Online | Milliseconds, in request path | Real-time | Medium-high |
| Edge | Milliseconds, no network round trip | Real-time, on-device only | High (per-platform builds) |

## A pattern that combines batch and online

A common hybrid:

- use **batch** inference for the expensive, slowly changing part of a prediction, like a user's long-term preference profile computed nightly,
- combine it at request time with a cheap **online** calculation that only adds what just happened, like the last few actions in this session.

You keep most of batch's cost efficiency, and still react to real-time context, without running the whole model online.

Choosing between these three isn't a one-off decision at kickoff. Revisit it as the product's latency and freshness needs change. A model that started as a nightly batch job can genuinely outgrow it once the product needs to respond within the same session.

## A real way this goes wrong

- An "online" service loads a 2 GB model on *every request* in a serverless function. Cold starts blow the latency target.
- Features are computed differently from how they were in training.
- An edge model is quantized so hard that recall collapses on rare classes.

The root mistake is choosing a serving mode because it's fashionable. Use batch for decisions that can wait, online for scores with a bounded latency and shared feature code, and edge only with a quality floor and a plan for shipping updates.

## When each is the wrong tool

- Online serving is overkill for a nightly email.
- Edge is the wrong place for a 1-billion-parameter network.
- Don't build a feature store for a model with three inputs.

Match the serving style to how fresh the decision really needs to be.
