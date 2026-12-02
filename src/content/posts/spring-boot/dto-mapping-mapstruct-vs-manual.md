---
title: "DTO Mapping in Spring Boot: MapStruct vs. Hand-Written Mappers"
slug: "dto-mapping-mapstruct-vs-manual"
description: "Comparing MapStruct's generated mappers against hand-written mapping code across boilerplate, performance, and how each handles change over time."
publishedAt: "2025-09-25"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - MapStruct
  - Backend Engineering
---

Every layered Spring Boot app eventually has to convert between entities and DTOs at the API boundary. The debate over how, a mapping library or plain constructors and static methods, tends to produce more opinions than the decision deserves.

Both approaches are fine. The right one mostly depends on how many fields you map, and how often the shapes on each side change separately.

## Manual mapping: no magic, no surprises

A static factory method, or a small mapper class that assigns each field by hand, is completely transparent. Anyone reading it sees exactly what happens, with full IDE navigation and no generated code to think about.

```java
public class OrderMapper {

    public static OrderDto toDto(Order order) {
        return new OrderDto(
                order.getId(),
                order.getStatus().name(),
                order.getCustomer().getEmail(),
                order.getLineItems().stream()
                        .map(OrderMapper::toLineItemDto)
                        .toList());
    }

    private static LineItemDto toLineItemDto(LineItem item) {
        return new LineItemDto(item.getProductId(), item.getQuantity(), item.getUnitPrice());
    }
}
```

This works well up to about a dozen fields and a handful of DTOs. Beyond that it starts to cost real time. Every new entity field needs a matching line, remembered by hand, in every mapper that touches it, and nothing fails at compile time if you forget. The field just quietly goes missing from the response, and a tester or a customer finds it, not the compiler.

## MapStruct: generated at compile time, not reflection

MapStruct is often confused with reflection-based mappers like ModelMapper or Dozer, but it works completely differently. It's an **annotation processor** that writes real Java mapping code at compile time. The generated code is what you would have written by hand, so it has none of the runtime reflection cost those other libraries carry.

```java
@Mapper(componentModel = "spring")
public interface OrderMapper {

    @Mapping(target = "customerEmail", source = "customer.email")
    OrderDto toDto(Order order);

    LineItemDto toDto(LineItem item);
}
```

```java
@Mapper(componentModel = "spring", uses = ProductMapper.class)
public interface OrderMapper {

    @Mapping(target = "status", expression = "java(order.getStatus().name())")
    @Mapping(target = "lineItems", source = "lineItems")
    OrderDto toDto(Order order);
}
```

`componentModel = "spring"` makes the generated class a Spring bean you can inject like anything else. Fields with matching names map automatically, with no code at all. `@Mapping` handles the exceptions: renamed fields, nested paths and computed values.

The real advantage over manual mapping is safety. With `unmappedTargetPolicy = ReportingPolicy.ERROR`, MapStruct **fails the build** when a target field has no matching source and no explicit mapping. That's the compile-time safety net manual mapping lacks.

```java
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface CustomerMapper {
    CustomerDto toDto(Customer customer);
}
```

## Where each one wins

**MapStruct** earns its setup cost once you have:

- several entities with a dozen or more fields each;
- several DTO versions per entity, like summary, detail and admin views;
- a team big enough that "someone forgot to map the new field" keeps happening.

The generated code is a real `.java` file you can open in `target/generated-sources`, so you don't lose debuggability the way you would with a reflection-based mapper.

**Manual mapping** wins for:

- small services;
- DTOs with real transformation logic that would fight the annotations anyway, like including fields based on the user's permissions;
- teams that want no build-time tooling and full control of every line.

Neither is wrong. The mistakes are using MapStruct by reflex for a three-field DTO, or sticking with manual mapping after forgotten fields have reached production more than once.

## A real way this goes wrong

MapStruct maps nested entities, including lazy collections, so serialising the DTO triggers an N+1 flood of queries. A field is renamed on the entity, and the mapper quietly sets it to null, because `unmappedTargetPolicy` is set to IGNORE. A hand-written mapper copies password hashes into a public DTO.

The mistake is mapping without deciding exactly what goes out. Fail the build on unmapped fields, map from queries built for that purpose, and never expose secrets.

## When it's the wrong tool

MapStruct is overkill for two fields. Manual mapping is the wrong choice for 80 near-identical properties that will drift apart over time. JSON views are not a security boundary. Whichever you pick, test it, with a policy that fails on unmapped fields.
