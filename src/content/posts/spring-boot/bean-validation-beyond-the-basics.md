---
title: "Bean Validation Beyond @NotNull: Groups, Custom Constraints, and Cross-Field Rules"
slug: "bean-validation-beyond-the-basics"
description: "Moving past @NotBlank and @Email to validation groups, custom constraint annotations, and cross-field rules that Bean Validation can express cleanly."
publishedAt: "2025-07-02"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Java
  - Validation
  - Backend Engineering
---

Most Spring Boot codebases use about five Bean Validation annotations, `@NotNull`, `@NotBlank`, `@Size`, `@Email` and `@Positive`, and then fall back to `if` statements the moment a rule gets slightly more interesting.

That's a missed opportunity. Bean Validation can handle rules across several fields, conditional requirements, and reusable custom rules. Keeping those rules declarative pays off the same way keeping them out of controllers does: the logic lives in one place, and you can test it without any HTTP.

## Validation groups for conditional rules

The same DTO often needs different rules in different situations. For example, an `id` must be absent when you create something, but present when you update it. **Validation groups** express that without copying the class.

```java
public interface OnCreate {}
public interface OnUpdate {}

public record UserRequest(
        @Null(groups = OnCreate.class) @NotNull(groups = OnUpdate.class) Long id,
        @NotBlank @Email String email,
        @NotBlank(groups = OnCreate.class) String password) {
}
```

```java
@PostMapping
ResponseEntity<UserDto> create(@Validated(OnCreate.class) @RequestBody UserRequest request) { ... }

@PutMapping("/{id}")
ResponseEntity<UserDto> update(@Validated(OnUpdate.class) @RequestBody UserRequest request) { ... }
```

Groups are most useful when only a handful of fields really differ by operation. If almost every field's rule changes between create and update, you probably want two separate DTOs, rather than one record straining to cover both through groups.

## Custom constraints for rules you check again and again

Any rule your team writes as an `if` statement in more than one place is a candidate for a **custom constraint**: a product SKU format, a currency code from an allowed list, the shape of a phone number. These belong in an annotation, not scattered across services.

```java
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SkuFormatValidator.class)
public @interface ValidSku {
    String message() default "must match format XX-000000";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

public class SkuFormatValidator implements ConstraintValidator<ValidSku, String> {
    private static final Pattern SKU_PATTERN = Pattern.compile("^[A-Z]{2}-\\d{6}$");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || SKU_PATTERN.matcher(value).matches();
    }
}
```

Returning `true` for `null` is deliberate. Whether a value may be missing is `@NotNull`'s job. Mixing both concerns into one validator makes the annotation harder to reuse on optional fields later.

## Rules across several fields

Some rules naturally involve more than one field: an end date that must come after the start date, or a discount that can't exceed the order total. Bean Validation handles these with **class-level constraints**, placed on the whole class rather than on one field.

```java
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = DateRangeValidator.class)
public @interface ValidDateRange {
    String message() default "endDate must not be before startDate";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

@ValidDateRange
public record BookingRequest(LocalDate startDate, LocalDate endDate, String roomId) {}

public class DateRangeValidator implements ConstraintValidator<ValidDateRange, BookingRequest> {
    @Override
    public boolean isValid(BookingRequest request, ConstraintValidatorContext context) {
        if (request.startDate() == null || request.endDate() == null) {
            return true; // let @NotNull handle absence
        }
        return !request.endDate().isBefore(request.startDate());
    }
}
```

Once more than two or three fields interact, a class-level constraint starts fighting the framework. At that point, plain validation code in the service layer, called explicitly and unit-tested directly, is easier to read.

Bean Validation is at its best for rules a reviewer can understand from the annotation alone. Once a validator needs comments to explain itself, it belongs outside the annotation system.

## A worked example

A `CreateOrderRequest` has:

- `@NotBlank` on `sku`;
- `@Min(1)` on `qty`;
- a class-level `@ValidOrder` that checks `qty * unitPrice` against a maximum;
- groups, so `id` must be `@Null` on create and `@NotNull` on update.

The controller uses `@Validated`, and the request body `@Valid`. A test using `LocalValidatorFactoryBean` checks the cross-field message.

A validator declared with `@Constraint(validatedBy = ...)` can even use Spring beans, through `ConstraintValidatorFactory`, so it can look up SKUs.

## Common mistakes

- Validating **after** business logic has already changed the object.
- `@Validated` on a service method called from inside the same class, so the Spring proxy is skipped and nothing is checked.
- Never specifying groups, so every group's rules run.
- `@Valid` on a DTO in a controller that isn't set up to trigger it, so invalid money amounts reach the service.
- Groups set the wrong way round, so create rules run on update.
- `@NotNull` on an `Optional`.
- Confusing a JSON `null` with a missing field.
- Expensive validators that query the database for every field.
- A custom constraint that keeps state and isn't thread-safe.
- Returning 500 instead of 400 because `MethodArgumentNotValidException` isn't handled.
- Forgetting `@Valid` on nested objects, which silently accepts junk.

## When it's the wrong tool

Bean Validation is not authorisation. Don't use it to clean HTML against XSS; that's a different layer. Complex object graphs may suit a dedicated validator class, or a JSON schema at the edge. If a rule needs a whole transaction's worth of data, put it in the domain. And you still need database constraints, and server-side checks even when the client validates too. Use Bean Validation at the edge, and keep the real invariants in the domain as well.
