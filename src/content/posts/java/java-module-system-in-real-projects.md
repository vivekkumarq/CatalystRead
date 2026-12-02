---
title: "The Java Module System in Real Projects"
slug: "java-module-system-in-real-projects"
description: "JPMS is easy to dismiss after a rough first encounter, but used selectively it solves real encapsulation problems the classpath never could."
publishedAt: "2025-06-21"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - JPMS
  - Modules
  - Architecture
---

The Java Platform Module System (JPMS), added in Java 9, has a reputation problem. Most developers first met it as an `IllegalAccessException` from a library reflecting into JDK internals, or a build that suddenly broke after an upgrade.

That rocky start hides what JPMS is actually good at: real, **enforced** walls between components, something the classpath never offered at all.

## The problem JPMS solves

Before modules, `public` meant public to the whole application, forever. Any class on the classpath could use any other class's public API, whether it was meant for internal use inside a library or was a genuine part of its contract.

`public` was the only privacy level bigger than a package, and packages offered no real protection either. Anyone could add a class with the same package name and get package-private access, a trick reflection-heavy frameworks used constantly.

```java
// module-info.java
module com.example.billing {
    requires java.sql;
    requires com.example.billing.api;

    exports com.example.billing.service;
    // com.example.billing.internal is NOT exported —
    // genuinely inaccessible outside this module, not just discouraged
}
```

With this declaration, `com.example.billing.internal` is invisible to every other module, even through reflection, unless the module explicitly `opens` that package. It's a real boundary enforced by the compiler and the runtime, not a naming convention or a code review rule.

Think of it as the difference between a "staff only" sign and a locked door.

## Where it pays off

**Large codebases with several teams.** When a monorepo has a dozen internal libraries owned by different teams, JPMS turns "this package is an implementation detail" into an enforceable rule instead of a comment. A team can refactor its internal classes freely, knowing nothing outside the module could have compiled against them.

**Smaller runtime images.** `jlink` can build a custom runtime containing only the JDK modules your app actually uses. That matters for container image size and start-up time.

```
jlink --module-path $JAVA_HOME/jmods:mods \
      --add-modules com.example.billing \
      --output custom-runtime
```

**Reliable configuration.** Module dependencies are checked at start-up, not discovered as a `ClassNotFoundException` three requests into production traffic. A missing `requires` fails immediately and clearly, before the app serves anything.

## Where it costs more than it's worth

| Situation | JPMS fit |
| --- | --- |
| Single-team application, moderate size | Usually not worth the migration cost |
| Heavy use of reflection-based frameworks (older Hibernate, Spring configs) | Friction from `opens` requirements |
| Library meant for broad consumption | Classpath and module path compatibility both need consideration |
| Clear internal library boundaries, multiple teams | Strong fit |

Most Spring Boot and similar framework-heavy apps still run on the classpath, not the module path. Those frameworks reflect into application classes for dependency injection and proxying, which needs explicit `opens` declarations. In a typical CRUD service, that adds ceremony without adding safety.

## A practical way to adopt it

You don't need to modularise everything to get value. A common, lower-risk approach:

- keep the application itself un-modularised, running on the classpath as the "unnamed module";
- modularise a few internal libraries where hiding implementation packages really matters, like a shared utility library or the core domain model.

```java
module com.example.core.domain {
    exports com.example.core.domain.model;
    exports com.example.core.domain.event;
    // pricing.internal, validation.internal stay hidden
}
```

Code on the classpath can still use modules from the module path, so this mixed setup works without forcing every consumer to modularise at the same time. Treat JPMS as a targeted tool for enforcing boundaries that already exist in your architecture, not an all-or-nothing migration.

## A real way this goes wrong

A library is split into 20 JPMS modules that export nothing useful, so users fall back to `--add-opens` in every launcher. Spring Boot's loader and JPMS fight each other, and tests need a different module graph from production.

The mistake is modularity as paperwork. If you aren't actually enforcing what reflection-heavy frameworks can open, a fat JAR with a clear package API is enough. Use `module-info` when you can name the public surface, and you test the launchers you actually ship.

## When it's the wrong tool

JPMS won't untangle cyclic spaghetti code by renaming folders. It's painful alongside many reflection frameworks. Don't modularise a weekend project. Adopt modules when you need strong encapsulation, and you're willing to maintain the launch scripts.
