---
title: "Shipping Spring Boot as a GraalVM Native Image"
slug: "graalvm-native-images-spring-boot"
description: "What actually changes when you compile Spring Boot to a GraalVM native image, and the reflection and initialization pitfalls that trip up the build."
publishedAt: "2025-11-03"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - GraalVM
  - Java
  - Performance
---

A GraalVM **native image** compiles your Java app ahead of time into a standalone executable. You lose the JVM's warm-up time and much of its memory use. In exchange, you accept a much stricter model: almost everything the app might do at runtime has to be knowable at build time.

Spring Boot 3's native support, built on Spring AOT and GraalVM's `native-image` tool, makes this practical for real applications. But it changes some assumptions JVM developers normally never have to think about.

## What the trade buys you

A native image starts in tens of milliseconds, instead of the one to several seconds a typical Spring Boot app takes on the JVM. It also uses a fraction of the memory at idle: there's no JIT compiler, no bytecode interpreter warming up, and no class metadata loaded just in case.

That matters a lot for:

- **serverless functions** billed by execution time;
- **Kubernetes services that scale often**, where JVM start-up is paid on every new instance.

It matters much less for a long-running service that stays up for days. There, the JVM's JIT eventually optimises hot code better than the ahead-of-time compiled binary, giving better steady-state throughput.

```bash
./mvnw -Pnative native:compile
```

```xml
<plugin>
    <groupId>org.graalvm.buildtools</groupId>
    <artifactId>native-maven-plugin</artifactId>
</plugin>
```

## Reflection is the recurring problem

To build a native image, GraalVM analyses which classes, methods and fields the app can possibly reach, and strips out everything else. It's like packing for a trip with a strict list: anything not on the list stays at home.

**Reflection** defeats that analysis, because the target of a reflective call is just a string resolved at runtime, invisible at build time.

Spring's own machinery (bean creation, `@Autowired`, `@Transactional` proxies) is already covered: Spring AOT generates the necessary hints automatically. The pain shows up in your own code, and in libraries not written with native images in mind, such as:

- Jackson mixins;
- custom `ObjectMapper` setup that reaches classes only through reflection;
- JPA entities with unusual proxy behaviour.

```java
@RegisterReflectionForBinding({OrderDto.class, LineItemDto.class})
@Configuration
public class NativeHints {
}
```

```java
@ImportRuntimeHints(OrderRuntimeHints.class)
@Configuration
public class OrderConfig {
}

class OrderRuntimeHints implements RuntimeHintsRegistrar {
    @Override
    public void registerHints(RuntimeHints hints, ClassLoader classLoader) {
        hints.reflection().registerType(LegacyPricingEngine.class,
                MemberCategory.INVOKE_DECLARED_CONSTRUCTORS,
                MemberCategory.INVOKE_DECLARED_METHODS);
    }
}
```

A missing reflection hint usually doesn't fail the build. It fails as a runtime exception in the compiled binary. So getting hints right means a full native compile, often several minutes, then running the real binary.

The native test support (`./mvnw -PnativeTest test`) catches most of these problems before they reach a real deployment.

## What you give up

By default, most classes' **static initialisation runs at build time**. That's where much of the start-up speed comes from. But it means any static field that depends on the runtime environment, like a value read from an environment variable when the class loads, can bake in the **build machine's** value instead. Anything that genuinely needs runtime initialisation has to be marked explicitly.

```java
@Bean
static NativeImageConfiguration nativeImageConfig() {
    return new NativeImageConfiguration(); // initialized at runtime, not build time
}
```

You also lose most runtime bytecode tricks. Some styles of AOP proxying, some dynamic class loading, and libraries that generate classes on the fly at start-up either don't work or need a native-specific code path.

Before committing a service to native images, check its dependencies for anything that generates classes dynamically. That predicts native-image pain much better than the size of the codebase.

## A real way this goes wrong

A native image is missing a hint for a repository that's reached through reflection. JVM tests pass, and production fails. Builds take 15 minutes, so nobody iterates. A security fix needs a full rebuild, and a forgotten reachability-metadata file breaks it.

The mistake is treating native as a runtime you'll get to know in production. Test the hint files in CI, keep a JVM build as a fallback, and have a reliable rebuild pipeline.

## When it's the wrong tool

If start-up is already about a second, and you depend on heavy reflection you won't write hints for, native images aren't worth it. They also complicate some Java agents. Use them for CLIs and functions, where start-up time and memory really matter and you're willing to maintain the metadata. If a staging run at production-like volume doesn't show the benefit, don't roll it out everywhere.
