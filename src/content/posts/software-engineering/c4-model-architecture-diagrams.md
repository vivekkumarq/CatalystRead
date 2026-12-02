---
title: "The C4 Model: Four Zoom Levels Beats a 200-Box Visio"
slug: "c4-model-architecture-diagrams"
description: "Simon Brown's C4: Context, Container, Component, Code, what to draw for onboarding, and what to leave in the IDE."
publishedAt: "2026-09-03"
category: "Software Engineering"
tags:
  - Software Engineering
  - Architecture
  - Documentation
  - C4
sources:
  - title: "The C4 model for visualising software architecture"
    author: "Simon Brown"
    publisher: "c4model.com"
    url: "https://c4model.com/"
  - title: "Software Architecture for Developers"
    author: "Simon Brown"
    url: "https://softwarearchitecturefordevelopers.com/"
---

Architecture diagrams usually fail by mixing **zoom levels**. On the same slide, one box is a whole company, another is a JVM process, and a third is a single class.

The **C4 model**, created by Simon Brown, fixes the zoom. Think of it like a map app: you can look at the country, the city, the street or the building, but each view stays at one level. It has four levels:

1. **Context**: your system, and the people and other systems around it.
2. **Container**: the things you deploy or run, like a single-page app, an API, a database or a queue.
3. **Component**: the major modules inside one container.
4. **Code**: classes. Usually skip this one. Your IDE shows it better.

## What a "container" is

It doesn't mean Docker. In C4, a container is any **process or data store** you deploy or operate: a Spring Boot app, a mobile app, Redis, S3.

The lines between boxes are **relationships, with a protocol and a purpose**, like "HTTPS/JSON, places orders", not just bare arrows.

Tools like C4-PlantUML and Structurizr generate diagrams from a model, so the diagram doesn't drift away from reality on its own. It still will if nobody updates the model.

```text
Person Customer → [Web App] → [Orders API] → [(PostgreSQL)]
                         ↘ [Stripe]
```

A context diagram should make sense to a new hire within five minutes on their first day. If you need a legend for 30 colours, you've drawn component-level detail on a context diagram.

## Keep the notation simple

- Stick to boxes and arrows. C4 deliberately keeps notation light.
- UML component diagrams are optional at level 3.
- **Sequence diagrams** complement C4. They show what happens at *runtime*, while C4 shows *static structure*.
- Don't put every Kafka topic on the context diagram.

If your organization has several systems, each one gets its own context diagram. One giant "all of IT" poster isn't C4.

## Governance without bureaucracy

- Store diagrams next to the code, for example in `docs/c4`.
- Review them in your ADRs (architecture decision records) when new containers appear.
- A pull request that adds a database should add a container box.

That's all the process you need.

## Getting started

Look at the example diagrams on c4model.com. Then redraw your "architecture" slide as just two diagrams: one context diagram, and one container diagram.

If you can't name your containers, you can't operate them. The model is a zoom control. Use it to stop drawing classes on the all-hands slide.
