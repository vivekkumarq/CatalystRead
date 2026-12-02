---
title: "Functional Route Guards and Resolvers in Angular"
slug: "angular-functional-route-guards-resolvers"
description: "Class-based guards are gone from the recommended path. Here's how functional guards and resolvers actually change route protection and data loading."
publishedAt: "2026-02-23"
updatedAt: "2026-09-16"
category: "Angular"
tags:
  - Angular
  - Routing
  - TypeScript
  - Frontend Engineering
---

A **route guard** decides whether navigation to a route may happen. A **resolver** fetches data before a route opens.

Class-based guards had one particular problem. To implement `CanActivate`, you had to write an injectable service, register it, and pass dependencies through a constructor, all for logic that was often a single `if`.

**Functional guards** shrink all that into a plain function, and resolvers follow the same pattern.

## From class to function

```typescript
// Before: a full injectable class for one check
@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(): boolean | UrlTree {
    return this.auth.isLoggedIn() ? true : this.router.createUrlTree(['/login']);
  }
}

// After: a function
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login']);
};
```

Registering it in the route config looks almost the same. You just point at the function instead of the class:

```typescript
export const routes: Routes = [
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () => import('./account.component').then(m => m.AccountComponent),
  },
];
```

What a guard can return:

- **`true`**: allow the navigation.
- **`false`**: cancel it.
- **A `UrlTree`**: redirect somewhere else.
- **An `Observable<boolean>` or `Promise<boolean>`**: still fully supported, so async checks, like confirming a session with the server, work as before.

## Combining guards instead of inheriting them

Because guards are just functions, you can build guard "factories" with ordinary functions. With classes, that needed awkward base classes or mixins:

```typescript
function requiresRole(role: string): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.hasRole(role) ? true : router.createUrlTree(['/forbidden']);
  };
}

export const adminGuard = requiresRole('admin');
export const editorGuard = requiresRole('editor');
```

One guard factory, configured with a parameter, reused across many routes, with no subclassing.

## Resolvers: the same shift

`ResolveFn` follows the same change. A resolver runs before the route opens, and its return value becomes available through `ActivatedRoute.data`:

```typescript
export const productResolver: ResolveFn<Product> = (route) => {
  const productService = inject(ProductService);
  const id = route.paramMap.get('id')!;
  return productService.getById(id);
};
```

```typescript
export const routes: Routes = [
  {
    path: 'products/:id',
    resolve: { product: productResolver },
    loadComponent: () => import('./product-detail.component').then(m => m.ProductDetailComponent),
  },
];
```

In the component, the resolved value arrives through `ActivatedRoute`. More conveniently, the router's `withComponentInputBinding()` feature maps resolved data straight onto a component input, with no manual subscription:

```typescript
@Component({ /* ... */ })
export class ProductDetailComponent {
  product = input.required<Product>(); // populated by the resolver
}
```

## Where resolvers cost you

Resolvers **block navigation** until they finish. The URL doesn't change, and the component doesn't render, until the data arrives.

- That's the right trade for data the page can't render without, like the product on a product detail page.
- It's the wrong trade for anything optional or slow, like analytics or a "related items" strip. For those, let the component render straight away, fetch inside it, and show a loading state, instead of stalling the whole navigation.

## Migrating

Angular's `CanActivateFn`, `CanDeactivateFn`, `CanMatchFn` and `ResolveFn` types cover every kind of guard and resolver. Nothing is missing.

Existing class-based guards keep working, so you can migrate gradually: convert a guard when you touch it, not in one big sweep. The biggest win comes from guard factories like `requiresRole`, which usually can't be pulled cleanly out of an existing class hierarchy.

## Examples

- A `canActivate` function reads `inject(Auth).user()`, then returns `true` or `Router.parseUrl('/login')`.
- A resolver returns `inject(Api).order(id)` as a promise, and the component receives it as an input.
- Tests call the guard inside `runInInjectionContext`, with a fake `Auth`.
- A **`CanMatch`** guard stops an admin chunk from even downloading for users who aren't allowed in. That's stronger than `canActivate`, which only runs after the download.

## Common mistakes

- Guards that make an HTTP call on every child navigation.
- Resolvers that never error out, leaving the route hanging forever.
- Returning `false` instead of a `UrlTree`, so the user sees a blank page.
- Confusing ordering when functional and class guards are mixed on the same route.
- Using a resolver for data that should be fetched in the component (for example, with `resource()`) so it can refresh.
- Redirect loops: the login guard sends users home, and the home guard sends them back to login.

## When guards and resolvers are the wrong tool

- Don't put permission checks that need the order's contents into a guard. Load the order, then check permissions in the service.
- Guards are the wrong place to record analytics page views.
- Resolvers that block navigation for non-critical widgets hurt responsiveness. Defer those instead.
- If every route needs the same auth check, an HTTP interceptor plus one guard on a parent route is enough.
- Feature flags in guards can strand users on old URLs. Show a disabled state instead.
