---
title: "Schema Registry: Compatibility Rules That Keep a Kafka Topic From Becoming a Truce"
slug: "confluent-schema-registry-compatibility"
description: "How Confluent Schema Registry stores Avro/Protobuf/JSON schemas with compatibility modes so producers and consumers can evolve without a coordinated outage."
publishedAt: "2026-09-16"
updatedAt: "2026-09-16"
category: "Confluent"
tags:
  - Engineering at Scale
  - Confluent
  - Apache Kafka
  - Data Engineering
sources:
  - title: "Schema Registry"
    publisher: "Confluent"
    url: "https://docs.confluent.io/platform/current/schema-registry/index.html"
  - title: "Compatibility types"
    publisher: "Confluent"
    url: "https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html"
---

A Kafka topic without a schema is a bag of bytes, plus an argument on Slack.

**Confluent Schema Registry** fixes that:

1. Each schema (Avro, Protobuf or JSON Schema) is stored behind an **ID**.
2. Producers embed that ID in every message.
3. Consumers fetch the writer's schema, and use it to decode the message.

The useful invention isn't the registry's HTTP API. It's the **compatibility check when you register a new schema**: BACKWARD, FORWARD, FULL, and their TRANSITIVE variants.

A new schema is **rejected** if it would break the consumers (or producers) you've said you care about.

## What the modes actually mean

People mix these up every week, so here they are plainly:

- **BACKWARD**: consumers using the *new* schema can read data written with the *old* one. This is the mode for when **consumers upgrade first**. Adding a field *with a default* is safe here, because new readers fill in the default for old messages.
- **FORWARD**: consumers still on the *old* schema can read data written with the *new* one. This is the mode for when **producers upgrade first**, and consumers lag behind.
- **FULL**: both at once.
- **TRANSITIVE**: applies the rule against the schema's **whole history**, not just the previous version. That's what you want if you actually keep old messages around.

These changes cause **poison messages** (messages consumers can't decode):

- removing a field,
- changing a field's type,
- reusing a field number (in Protobuf).

The registry's job is to be the **bad guy in CI**. If someone can `curl -X POST` a breaking schema into production with no gate, you have a wiki, not a registry.

## The ID is part of the contract

The wire format is: a magic byte, then the **schema ID**, then the payload. So the registry sits on the **deserialization path**.

- **Cache schemas in the client.** A registry outage shouldn't mean a fetch for every message. But a freshly started consumer still needs the registry, or a local cache of IDs.
- **Treat Schema Registry as production**: run it highly available, back up its schemas topic (`_schemas`), and use ACLs so not every app can overwrite `com.company.Order`.

**Subject naming** (`TopicNameStrategy` versus naming by record) decides how many schemas share one compatibility timeline.

- One schema per topic is simpler.
- Sharing one record name across topics can be right for a type reused everywhere, and a big blast radius when it isn't.

## How compatibility goes wrong

**The wrong mode for your upgrade order.** BACKWARD on a topic where *producers* deployed first, added a required field with no default, and old consumers exploded.

The fix: choose the mode from the upgrade order you *actually* practise, and enforce it in CI against the registry.

**`NONE` "temporarily".** It becomes permanent.

**Sloppy JSON Schema.** JSON Schema with loose `additionalProperties` makes compatibility checks theatre.

**Format-specific traps.**

- Protobuf: never reuse field numbers.
- Avro: unions and enum evolution are sharp.

**Rebuilding IDs.** If you dump the registry and rebuild it with new IDs, every message on disk becomes undecodable. The schema ID space is part of your backup.

**Multiple clusters.** Replicate schemas too, or you can't mirror topics.

**Unknown IDs stall consumers.** A poison message with an unknown ID will stall a consumer, unless you have a skip or dead-letter policy.

Compatibility is really a **social protocol**: the rule is how teams negotiate timing. Write "consumers upgrade first" right next to BACKWARD.

Test with a **matrix** of old and new readers and writers in CI, not just "the latest schema parses one sample".

## What to take away

- Enforce the compatibility mode that matches who upgrades first. Don't guess.
- Cache schema IDs in clients, and run the registry with the availability of a control plane.
- Never rebuild schema IDs, and back up the schemas topic.
- Add CI that registers against the real compatibility rule, plus a reader/writer matrix.
