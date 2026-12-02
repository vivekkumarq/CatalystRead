---
title: "ClassLoaders Demystified"
slug: "classloaders-demystified"
description: "ClassLoaders quietly decide how your code finds classes, why two copies of the same class can coexist, and why app servers leak metaspace."
publishedAt: "2025-04-09"
updatedAt: "2026-09-16"
category: "Java"
tags:
  - Java
  - ClassLoaders
  - JVM
  - Application Servers
---

Most Java developers never think about class loading until something breaks in a way that makes no sense:

- a `ClassCastException` between two instances of what looks like the exact same class;
- a `NoClassDefFoundError` for a class that's clearly on the classpath.

Both come from the same mechanism, the **class loader hierarchy**. Once you understand it, these stop being mysteries and become problems you can diagnose.

## The delegation hierarchy

By default, the JVM loads classes through a chain of loaders:

- **Bootstrap class loader:** loads core JDK classes like `java.lang.*`. It's written in native code and has no parent.
- **Platform class loader:** loads the other JDK modules.
- **Application (system) class loader:** loads classes from your application's classpath.

When your code asks for a class, the application loader first passes the request to its parent, which passes it to **its** parent, all the way up to bootstrap. Only if none of them can find the class does the original loader try to load it itself.

This **parent-first** model stops application code from shadowing core JDK classes. You can't accidentally define your own `java.lang.String` and have it used instead of the real one, because bootstrap always gets first refusal. It's like a request going up the chain of command: head office always gets the first say.

```java
public class LoaderInspector {
    public static void main(String[] args) {
        System.out.println(String.class.getClassLoader());   // null — loaded by bootstrap
        System.out.println(LoaderInspector.class.getClassLoader()); // app class loader
    }
}
```

## A class is identified by its loader, not just its name

This is the part that causes real confusion. To the JVM, "the same class" means the same **fully qualified name and the same defining class loader**, not just the same name.

Two different class loaders can each load `com.example.Widget`, from the same bytecode or different bytecode, and the JVM treats the results as two completely unrelated types.

```java
Object widgetFromA = loaderA.loadClass("com.example.Widget").getDeclaredConstructor().newInstance();
Object widgetFromB = loaderB.loadClass("com.example.Widget").getDeclaredConstructor().newInstance();

// Throws ClassCastException even though the source is identical —
// they are different types as far as the JVM is concerned
Widget w = (Widget) widgetFromA;
```

This is exactly what happens in application servers and plugin systems that give each deployed app, or each plugin, its own class loader for isolation.

It's a feature: it lets two web apps each bundle a different version of the same library without clashing. But it means objects passed between isolated parts must go through **shared interfaces**, loaded by a common parent loader, never through the isolated implementation classes directly.

## Where leaks come from

Metaspace, where class metadata lives, is only freed when a class's defining loader **and** every class it loaded become unreachable.

In practice: if anything outside a custom class loader still holds a reference to one of its classes, the **entire** loader stays in memory, with every class and byte of metadata it loaded. Common culprits are a `ThreadLocal` that was never cleared, a static field in a shared class, or a thread that outlives the deployment.

| Common leak source | Why it holds the loader alive |
| --- | --- |
| Unremoved `ThreadLocal` values | Thread-local map entry references the object, which references its class, which references its loader |
| Threads started by the app, not stopped on shutdown | Thread's context class loader field |
| JDBC drivers registered but not deregistered | `DriverManager`'s static registry holds the driver instance |
| Static caches in shared/parent-loaded classes | Cache entry references a class from the child loader |

This is the classic "hot redeploy leaks metaspace" problem in application servers. Every redeploy creates a new class loader. If the old one can't be garbage collected for one of these reasons, loaders, and their whole class graphs, pile up until you get `OutOfMemoryError: Metaspace`.

A heap dump analyser that shows retained class loaders is the fastest way to confirm this. Eclipse MAT's "duplicate classes" and leak-suspects reports are good starting points.

## A real way this goes wrong

A plugin is loaded in a child class loader, then cached in a static map in the parent. The plugin JAR is "unloaded", but its class stays alive. File handles leak, and reloading the plugin throws a `LinkageError` for duplicate classes. Elsewhere, an app compares classes with `==` across loaders, and equality fails.

The mistake is forgetting that the loader is part of a type's identity. Don't store plugin classes in the parent's statics, and only close a loader once no instances of its classes remain.

## When you don't need this

Deep class loader graphs are unnecessary for a simple Spring Boot fat JAR, and OSGi-style systems are overkill for one team. If a separate process would isolate things better, don't invent a plugin loader. Learn class loaders to debug `ClassNotFoundException` and leaks, not to design a new module system on a Friday.
