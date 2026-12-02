---
title: "Test Slices: @WebMvcTest, @DataJpaTest, and Knowing When to Skip Them"
slug: "spring-boot-test-slices-webmvctest-datajpatest"
description: "How Spring Boot's test slice annotations work, where they save real time, and the point at which reaching for @SpringBootTest is the better call."
publishedAt: "2025-05-13"
updatedAt: "2026-09-16"
category: "Spring Boot"
tags:
  - Spring Boot
  - Testing
  - Java
  - Backend Engineering
---

`@SpringBootTest` loads the **entire** application context: every bean and every auto-configuration. That's right for genuine end-to-end tests. But using it by default for every test class is the biggest reason test suites end up taking twenty minutes.

**Test slices** load only the beans one layer needs. Using them on purpose is one of the most valuable habits in a Spring codebase.

## What a slice actually loads

`@WebMvcTest` starts only the web layer: controllers, `@ControllerAdvice`, filters, Jackson setup and Bean Validation. It deliberately leaves out `@Service` and `@Repository` beans, so anything a controller depends on has to be mocked.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {

    @Autowired MockMvc mockMvc;

    @MockBean OrderService orderService;

    @Test
    void returnsOrderById() throws Exception {
        when(orderService.findById(1L)).thenReturn(new OrderDto(1L, "SHIPPED"));

        mockMvc.perform(get("/api/orders/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SHIPPED"));
    }
}
```

This test starts in a fraction of the time a full context takes, because Hibernate, the connection pool and every unrelated service are never created. It's also a more honest test of the controller: it checks request mapping, serialisation and validation, without pretending to test the service layer too.

`@DataJpaTest` is the mirror image, for persistence. It sets up an embedded database (or a real one through Testcontainers, with the right setup), `@Entity` scanning and Spring Data repositories, and skips the web layer and most services.

```java
@DataJpaTest
class OrderRepositoryTest {

    @Autowired TestEntityManager entityManager;
    @Autowired OrderRepository orderRepository;

    @Test
    void findsOrdersByStatus() {
        entityManager.persist(new Order("SHIPPED"));
        entityManager.persist(new Order("PENDING"));

        List<Order> shipped = orderRepository.findByStatus("SHIPPED");

        assertThat(shipped).hasSize(1);
    }
}
```

By default, `@DataJpaTest` uses an in-memory database and rolls back each test's transaction. That's fast, but it doesn't test the SQL dialect your production database actually speaks. A query that works on H2 can fail on Postgres. Adding `@Testcontainers` with a real Postgres container closes that gap, at a modest cost in start-up time.

## Where slices stop making sense

Slices are worth it when a test genuinely needs only one layer. They stop helping, and start hiding bugs, once the real point of a test is that the layers work **together**: a request passing through the full filter chain, into a real service, across a real transaction boundary, leaving the right data in the database.

Mocking the service in a `@WebMvcTest` can't catch a controller and service that disagree about who validates input, or a `@Transactional` boundary in the wrong place.

A good rule of thumb:

- use `@WebMvcTest` and `@DataJpaTest` for most of your suite, where each test checks one layer;
- keep a smaller number of `@SpringBootTest(webEnvironment = RANDOM_PORT)` tests for the critical paths that must prove the whole stack is wired correctly, like checkout, login and payment capture.

If most of your suite is full-context tests "just to be safe", you pay the start-up cost on every test without getting much more confidence. Eventually the slow suite trains the team to run it less often, which defeats the point of having it.

## A worked example

- `@WebMvcTest(OrderController.class)` with `@MockBean OrderService` checks the JSON and the status codes.
- `@DataJpaTest` with Testcontainers checks a repository query against real Postgres.
- One `@SpringBootTest` smoke test proves the whole context loads.

You don't use `@SpringBootTest` for every controller assertion. And you `@Import` a security test config, so slices still include the filter chain you care about.

## Common mistakes

- A slice that's missing a converter, so the test only passes in full-context runs.
- `@MockBean` on everything, until the slice tests nothing meaningful. Sometimes the controller's mapping bugs are the only thing left untested.
- Reusing a dirty `@DataJpaTest` context with rows left over from another test.
- `@Transactional` tests that never commit, so they never hit commit-time constraints.
- Flaky tests that depend on the current time.
- A `@WebMvcTest` without security, followed by surprise 401s in production.
- `@SpringBootTest` everywhere, and a 40-minute CI run.
- `@DataJpaTest` on H2 while production relies on Postgres-specific SQL.

## When slices are the wrong tool

A unit test of a pure function doesn't need Spring at all. End-to-end tests are the wrong default for a mapper. If the wiring **is** the product, with many auto-configurations, a narrower `@SpringBootTest` may be the honest choice. Skip slices when they keep fighting a custom `WebMvcConfigurer` you always need, and document a reusable `@Import` instead.

Mix them: slices for speed, Testcontainers tests for the SQL you depend on, and a few full tests for the wiring.
