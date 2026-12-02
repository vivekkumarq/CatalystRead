---
title: "Consistent Error Handling in Spring Boot REST APIs"
slug: "spring-boot-rest-api-error-handling"
description: "Design one error contract for your whole API using @RestControllerAdvice, ProblemDetail, and validation groups."
publishedAt: "2026-08-10"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - REST APIs
  - Java
  - Backend Engineering
---

Nothing damages trust in an API faster than inconsistent errors: a stack trace here, a bare 500 there, three different JSON shapes for the same kind of failure.

The good news: Spring Boot gives you everything you need to define **one error contract** and use it everywhere.

## Start with the contract

Since Spring Framework 6, the built-in `ProblemDetail` type implements [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457), the standard format for HTTP API errors (Problem Details). Using it means your errors follow a public standard instead of a home-made format:

```json
{
  "type": "https://api.example.com/problems/validation",
  "title": "Request validation failed",
  "status": 400,
  "detail": "2 fields are invalid",
  "instance": "/api/orders",
  "errors": [
    { "field": "email", "message": "must be a well-formed email address" },
    { "field": "quantity", "message": "must be greater than 0" }
  ]
}
```

## One place handles every error

A single `@RestControllerAdvice` class is the one place where every exception becomes a response. Nothing else in the codebase should build error responses.

```java
@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail onValidationError(MethodArgumentNotValidException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        problem.setTitle("Request validation failed");
        problem.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(err -> Map.of("field", err.getField(),
                                   "message", Objects.requireNonNullElse(err.getDefaultMessage(), "invalid")))
                .toList());
        return problem;
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    ProblemDetail onNotFound(ResourceNotFoundException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.NOT_FOUND);
        problem.setTitle("Resource not found");
        problem.setDetail(ex.getMessage());
        return problem;
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail onUnexpected(Exception ex) {
        // Log with full detail internally; expose nothing sensitive externally.
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
        problem.setTitle("Unexpected error");
        return problem;
    }
}
```

Two details matter here:

1. **The catch-all handler logs everything but returns almost nothing.** Internal details, like exception messages from deep in the stack, are an information leak.
2. **Business exceptions like `ResourceNotFoundException` are part of your domain's vocabulary.** Controllers throw them and never think about HTTP.

## Let validation do the heavy lifting

Bean Validation moves input rules out of `if` statements and into declarations:

```java
public record CreateOrderRequest(
        @NotBlank String customerId,
        @Email String email,
        @Positive int quantity,
        @NotNull ProductCode productCode) {
}
```

With `@Valid` on the controller parameter, invalid requests never reach your service layer. They go straight to the advice above and come out in the standard error shape automatically.

## Map exceptions on purpose

A useful discipline is a small, fixed set of categories, so every failure falls into one of a few buckets:

| Bucket | HTTP status | Thrown as |
| ------ | ----------- | --------- |
| Invalid input | 400 | Bean Validation |
| Not authenticated | 401 | Security filter chain |
| Not permitted | 403 | `AccessDeniedException` |
| Missing resource | 404 | `ResourceNotFoundException` |
| Business rule violated | 409 or 422 | `BusinessRuleException` |
| Anything else | 500 | Catch-all |

If a new exception doesn't fit a bucket, that's a design conversation, not an excuse for a new response shape.

## In short

- Use `ProblemDetail`, so your error format is a standard, not an invention.
- Put every exception-to-response mapping in one `@RestControllerAdvice`.
- Keep 500 responses vague; make 4xx responses actionable.
- Treat your set of exceptions as part of the API contract, and document it.

An API with boring, predictable errors is a joy to integrate with, and it takes about an afternoon to set up.

## A worked example

The `@RestControllerAdvice` maps:

- `MethodArgumentNotValidException` to 400, with field errors;
- `EntityNotFoundException` to 404;
- `AccessDeniedException` to 403;
- anything unknown to 500, with a correlation id.

The body looks like `{ "code": "ORDER_NOT_FOUND", "message": "...", "requestId": "..." }`, and stack traces never leak. A MockMvc test checks both the JSON and the status. The service layer throws domain exceptions, never HTTP ones.

## Common mistakes

- Swallowing exceptions.
- Different JSON shapes from different controllers.
- Returning 200 with an error flag inside.
- Error messages that help attackers work out which users exist.
- Advice ordering clashing with Spring Security.
- Not handling `AsyncRequestTimeoutException`.
- Logging personal data inside the error response.
- An `@ExceptionHandler(Exception.class)` that swallows 404s too.
- A global handler returning 500s with full stack traces.

## When this is the wrong tool

gRPC and GraphQL have their own error models. Apps that render HTML may want an error page, not JSON. Don't use REST advice for Kafka consumers. If your validation library already produces RFC 7807-style responses, use that rather than a parallel custom format. Even for internal clients with a typed SDK, keep a stable enum of error codes. And a three-endpoint service doesn't need a huge exception hierarchy; a small problem+json-style contract is plenty.
