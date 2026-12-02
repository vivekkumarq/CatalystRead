---
title: "The Foreign Function and Memory API: Replacing JNI Without Pretending C Is Java"
slug: "java-foreign-function-memory-api"
description: "JEP 454: Arena, MemorySegment, Linker, and why bounded lifetimes beat ByteBuffer folklore for off-heap and native calls."
publishedAt: "2026-09-02"
category: "Java"
tags:
  - Java
  - FFM API
  - JNI
  - Performance
sources:
  - title: "JEP 454: Foreign Function & Memory API"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/454"
  - title: "JEP 442: Foreign Function & Memory API (Third Preview)"
    publisher: "OpenJDK"
    url: "https://openjdk.org/jeps/442"
---

JNI works, but it's a tax: `native` methods, `javac -h`, fragile binary interfaces, and `DirectByteBuffer` lifetimes that nobody owns.

The **Foreign Function & Memory API** (FFM, JEP 454, final in JDK 22) is the JDK's supported way to:

- allocate memory outside the Java heap;
- describe C data layouts;
- call native functions through a `Linker`.

It isn't a reason to rewrite working JNI code over a weekend. It is a reason to stop writing **new** JNI for libraries you could call straight from Java.

## Arenas control lifetimes

A `MemorySegment` is a range of memory addresses with two kinds of bounds:

- **spatial bounds:** how big it is;
- **temporal bounds:** how long it lives, set by an `Arena`.

When the arena closes, its segments become invalid. Using one after that fails predictably, instead of corrupting memory. Think of an arena as a hotel booking: when you check out, every room key stops working at once.

- **Confined arenas** are for a single thread.
- **Shared arenas** allow several threads, and give you more responsibility.
- **Auto arenas**, tied to a `Cleaner`, also exist. But for native calls you understand, prefer explicit try-with-resources.

```java
try (Arena arena = Arena.ofConfined()) {
  MemorySegment s = arena.allocate(1024);
  Linker linker = Linker.nativeLinker();
  SymbolLookup stdlib = linker.defaultLookup();
  MethodHandle strlen = linker.downcallHandle(
      stdlib.find("strlen").orElseThrow(),
      FunctionDescriptor.of(ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));
}
```

`MemoryLayout` describes structs and their padding. Getting padding wrong is still a C bug; FFM just lets you write it in Java. Alignment matters more on AArch64 than x86-era JNI habits will have taught you.

## Downcalls, upcalls, and permissions

- **Downcalls** go from Java into C.
- **Upcalls** go from C back into Java, using `Linker.upcallStub`. The stub needs a live segment, so don't leak upcall stubs.

Restricted operations, like `System.load` and native access, need `--enable-native-access` (or module flags) on modern JDKs. That flag is a feature, not a nuisance: native access is a security boundary.

**Performance:** FFM can match or beat JNI, by avoiding some copies and specialising the linking. It won't beat a well-tuned JVM intrinsic, so measure. Copying a 16-byte struct is not why your p99 is 200 ms.

## When JNI still wins

Keep existing large JNI code, like graphics or database drivers. Keep code that needs JVM TI or undocumented HotSpot internals.

FFM is for POSIX calls, vendor C libraries, and off-heap data structures you used to fake with `Unsafe`. `Unsafe` is being locked down, and FFM plus `VarHandle` on segments is the path to replace it.

Read JEP 454's goals and non-goals. Then wrap one library in a small Java facade that never exposes `MemorySegment` to the rest of the app. The API is powerful enough to scatter lifetime bugs everywhere if every service touches arenas directly.
