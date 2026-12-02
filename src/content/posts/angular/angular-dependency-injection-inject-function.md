---
title: "Angular DI After inject(): What Actually Changed"
slug: "angular-dependency-injection-inject-function"
description: "The inject() function didn't just shorten constructors. It decoupled dependency lookup from class instantiation entirely, and that changes what's possible."
publishedAt: "2026-02-09"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Dependency Injection
  - TypeScript
  - Frontend Engineering
---

For most of Angular's history, constructor injection was the only way to get a dependency from the injector. It worked, but it tied dependency injection (DI) to creating a class. You could only inject things inside a constructor, and only inside classes.

The **`inject()`** function breaks that link, and the effects go well beyond saving a few lines of constructor boilerplate.

## The obvious win: less ceremony

```typescript
// Before
@Component({ /* ... */ })
export class UserProfile {
  constructor(
    private readonly userService: UserService,
    private readonly router: Router,
    private readonly destroyRef: DestroyRef,
  ) {}
}

// After
@Component({ /* ... */ })
export class UserProfile {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
}
```

For classes with many dependencies, this alone is a real improvement. You don't scroll past ten constructor parameters to find the actual logic. But it's a side benefit, not the main point.

## The real change: injecting outside constructors

`inject()` works anywhere code runs inside an **injection context**. That includes:

- field initializers,
- factory functions passed to providers,
- route guards and resolvers,
- app initializers.

That's the big shift: dependency injection is no longer only a class feature.

```typescript
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
```

A guard used to need a class, with a `canActivate` method and its own constructor, just to get hold of `AuthService`. Now it's a plain function. The same goes for resolvers, functional HTTP interceptors and `provideAppInitializer`.

## Reusable injection logic

Because `inject()` is just a function call inside an injection context, you can wrap it in your own helper and reuse that helper across components. Constructor injection could never express this cleanly:

```typescript
function injectCurrentUser() {
  const auth = inject(AuthService);
  return toSignal(auth.currentUser$, { initialValue: null });
}

@Component({ /* ... */ })
export class Header {
  currentUser = injectCurrentUser();
}
```

This pattern is sometimes called a "composable" or an "inject function". The idea is borrowed from Vue's composables and React's hooks. It lets you pull out shared logic, like a debounced query parameter, a media query listener or a feature flag check, into a reusable piece that still works with DI, without writing a service class for each one.

## The rule you can't break

`inject()` only works **synchronously**, at the **top level** of an injection context. Get it wrong and it fails in confusing ways:

```typescript
@Component({ /* ... */ })
export class Bad {
  ngOnInit() {
    // Throws: inject() must be called from an injection context
    const service = inject(SomeService);
  }
}
```

The fix is always the same. Call `inject()` in a field initializer or the constructor, store the result, and use the stored reference later. If you need a dependency inside a callback or an async function, grab it beforehand:

```typescript
export class Bad {
  private readonly service = inject(SomeService); // capture here
  ngOnInit() {
    this.service.load(); // use here
  }
}
```

## When a constructor is still fine

`inject()` doesn't replace constructor injection. For a simple component with one or two dependencies, a constructor is still perfectly normal, and arguably easier for newcomers to find.

Reach for `inject()` when:

- you're writing functional guards, resolvers or interceptors,
- you want to pull out reusable logic,
- a long constructor parameter list has become the hardest part of the file to read.

## Examples

- A functional interceptor calls `inject(AuthStore)` at the top of the function, not later inside a closure after an `await`.
- A helper like `createRepo()`, called from a constructor, also uses `inject` within the injection context.
- Tests run it with `TestBed.runInInjectionContext(() => createRepo())`.
- `inject(DestroyRef)` registers cleanup, like aborting a request when the component is destroyed.
- Field initializers such as `private api = inject(Api)` replace a constructor with 12 parameters.

## Common mistakes

- Calling `inject()` inside a `setTimeout` or after an `await`. There's no injection context there.
- Using `inject` in a plain exported function that's called from a click handler.
- Two `providedIn: 'root'` services that `inject()` each other in a circle.
- Overriding a token in a component's providers, but still getting the root instance, because `inject` ran in the wrong injector (the route's, not the component's).
- Using `inject` in a library that still has to support Angular 13.

## When not to use inject()

- Constructor injection is still fine, and often clearer, for a class with two required dependencies.
- Don't use `inject` to hide a "service locator" inside random utility functions.
- To get `document` during server-side rendering, use the `DOCUMENT` token. Don't touch the global.
- For an optional dependency, use `inject(Foo, { optional: true })` instead of try/catch.
- Don't call `inject` in tight loops. It isn't a performance tool.
