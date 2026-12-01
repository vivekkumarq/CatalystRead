---
title: "CTEs and Recursive Queries: Solving Hierarchies in SQL"
slug: "ctes-and-recursive-queries"
description: "How common table expressions clean up nested subqueries, and how recursive CTEs turn hierarchical data into a solvable SQL problem."
publishedAt: "2025-05-04"
updatedAt: "2026-09-16"
category: "Databases"
tags:
  - Databases
  - SQL
  - PostgreSQL
  - Query Optimization
  - Data Modeling
---

A query with three levels of nested subqueries can be perfectly correct and still impossible to read. Three brackets deep, keeping track of which alias means which intermediate result is real mental effort, and every reviewer has to rebuild the logic from the inside out.

**Common table expressions** (CTEs) let you name each step, so the query reads top to bottom in the order you actually thought about it.

## CTEs are about readability, not magic

A `WITH` clause does nothing a subquery couldn't. It names an intermediate result so you can refer to it, once or several times, in the main query. The value is all in structure and readability.

```sql
WITH high_value_customers AS (
    SELECT customer_id, sum(total) AS lifetime_value
    FROM orders
    WHERE status = 'completed'
    GROUP BY customer_id
    HAVING sum(total) > 5000
),
recent_orders AS (
    SELECT customer_id, order_id, total
    FROM orders
    WHERE created_at > now() - interval '30 days'
)
SELECT h.customer_id, h.lifetime_value, count(r.order_id) AS recent_order_count
FROM high_value_customers h
LEFT JOIN recent_orders r ON r.customer_id = h.customer_id
GROUP BY h.customer_id, h.lifetime_value;
```

One caveat, depending on your database version. Before version 12, Postgres always computed each CTE completely before the main query, which stopped the planner from pushing filters into it. Since version 12, Postgres folds a CTE into the main query when that's safe, just like a subquery. You can still force it to be computed once with `MATERIALIZED`, which is useful when you deliberately want that.

## Where CTEs become essential: recursion

`WITH RECURSIVE` is the part subqueries can't replace at all. It lets a query refer to its own output, which is exactly what you need to walk trees and graphs: org charts, category trees, bills of materials, or the replies in a comment thread.

```sql
WITH RECURSIVE org_chart AS (
    -- Anchor: the top of the hierarchy
    SELECT id, name, manager_id, 1 AS depth
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    -- Recursive step: join back to the CTE's own growing result
    SELECT e.id, e.name, e.manager_id, oc.depth + 1
    FROM employees e
    JOIN org_chart oc ON e.manager_id = oc.id
)
SELECT id, name, depth
FROM org_chart
ORDER BY depth, name;
```

Here's how it runs:

1. The **anchor** query runs once to seed the result: here, the person at the top with no manager.
2. The **recursive** part then runs again and again. Each time, it joins only against the rows produced by the **previous** round, and adds what it finds to the result.
3. It stops when a round finds no new rows.

So the whole tree is walked inside the database, not by your app sending one query per level.

## Guarding against endless loops

Real hierarchical data sometimes contains loops, for example a data-entry mistake that makes someone their own manager's manager. An unguarded recursive CTE on looped data runs forever, or until it hits the statement timeout. Track the path you've taken and stop when you revisit a node:

```sql
WITH RECURSIVE org_chart AS (
    SELECT id, name, manager_id, ARRAY[id] AS path
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, oc.path || e.id
    FROM employees e
    JOIN org_chart oc ON e.manager_id = oc.id
    WHERE NOT e.id = ANY(oc.path)  -- stop if we've seen this node already
)
SELECT * FROM org_chart;
```

## Recursive query or something else?

For shallow, occasional hierarchy queries, a recursive CTE is simpler and more consistent than fetching flat rows and rebuilding the tree in application code.

For very deep or very frequently walked hierarchies, consider storing each row's ancestry directly, with a **materialised path** or **nested sets**. That makes writes more complex in exchange for faster reads. It's worth it only once profiling shows the recursive query is actually the bottleneck, not by default.

## A real way this goes wrong

A recursive CTE walks an org chart with no loop guard. One bad row makes a manager report to themselves, and the query runs until it times out, tying up a worker.

Separately, a CTE is referenced twice and, because the planner didn't materialise it, it runs twice, scanning a big table twice. The author assumed it behaved like a temp table.

The fixes: use the `CYCLE` clause or a path array, cap the depth, check `EXPLAIN`, and use `MATERIALIZED` when you really mean "compute this once".

## When it's the wrong tool

Recursive SQL isn't ideal for graphs that are written to often and walked deeply and constantly; a graph database, or a closure table maintained by the app, may fit better. If a temporary table with indexes would be clearer, use that instead of a CTE. And never run unbounded recursion over user-created trees inside a web request without a limit. Use CTEs for readability, and recursion for hierarchy walks whose size you can bound.
