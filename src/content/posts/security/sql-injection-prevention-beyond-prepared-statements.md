---
title: "SQL Injection Prevention Beyond Prepared Statements"
slug: "sql-injection-prevention-beyond-prepared-statements"
description: "Parameterized queries solve the classic SQL injection case, but ORMs, dynamic identifiers, and second-order injection still find ways through."
publishedAt: "2025-02-27"
updatedAt: "2026-09-16"
category: "Security"
tags:
  - Security
  - SQL Injection
  - Database
  - Web Security
---

**SQL injection** is when user input ends up being run as part of a SQL query. Prepared statements have been the standard answer for so long that most developers treat the problem as closed.

For the textbook case, a query built by gluing strings together with raw user input, it mostly is. But SQL injection still turns up in modern code, almost always where it doesn't look like the textbook: inside an ORM, in a table or column name built from input, or in data that was safely stored once and then trusted forever after.

## The gap ORMs leave open

ORMs parameterise queries automatically when you use their query builder as intended, so teams using one often assume injection is no longer their problem. But nearly every ORM also has an escape hatch for raw SQL, for things the builder can't express, and that hatch gives you no protection at all on its own.

```javascript
// Parameterized by the ORM — safe
User.findAll({ where: { email: userInput } });

// Raw query interpolation — reintroduces the exact vulnerability
// the ORM exists to prevent
User.sequelize.query(`SELECT * FROM users WHERE email = '${userInput}'`);
```

Raw query methods aren't the problem; sometimes you genuinely need them for speed or for a query the builder can't produce. The problem is that they look like every other ORM call. A reviewer skimming a diff gets no visual signal that this line needs injection checking. Treat every raw query call with the same care as hand-written SQL.

## What parameters don't cover

Prepared statements protect **values**: the things that go where a literal like `'abc'` or `42` would go. They don't protect **identifiers**, meaning table names, column names and `ORDER BY` targets, because standard SQL doesn't allow a placeholder in those positions.

So an app that lets users choose a sort column through a query parameter, and drops it straight into `ORDER BY`, is injectable even if every other part of the query is parameterised.

```python
# Still injectable, even with parameterized values elsewhere
query = f"SELECT * FROM products ORDER BY {sort_column}"

# Safe: validate against an allowlist before use
ALLOWED_SORT_COLUMNS = {"price", "name", "created_at"}
if sort_column not in ALLOWED_SORT_COLUMNS:
    raise ValueError("invalid sort column")
```

The fix is always an **allow-list**, never "sanitising". There's no reliable way to escape an identifier the way you can escape a value, so the only safe approach is checking the input against a known set of options before it ever reaches the query.

## Second-order injection: trusted data that isn't

The sneakier case is data that was safely inserted with a parameterised query, sits in the database looking perfectly normal, and later gets read back and glued into a **different** query without parameters.

A username containing a single quote is stored safely. Later, a background job builds a report query by pasting that stored username into a new SQL string, and the injection fires on the way out, even though the original write did everything right.

This tends to happen exactly where teams don't look: admin tools, internal reporting scripts and data migration jobs, which are often held to a lower bar because "it's internal". The rule that closes the gap is simple to say and easy to forget: parameterise every query based on where the data is **going**, not on how trustworthy it seemed when it **arrived**.

## A worked example

- Use prepared statements for every value.
- Use an allow-list for `ORDER BY` columns.
- Never build table or column names from user input.
- Build dynamic filters as `AND col = ?` with bound values.
- Add a linter or Semgrep rule that flags SQL built from strings.
- Write tests with a `'` in names.

Stored procedures that concatenate strings inside them aren't a fix. Prefer the ORM's `where` API to raw strings, and when you do write raw SQL, always bind parameters.

## Common mistakes

- `${id}` inside template-literal SQL.
- Home-made `escape` functions.
- `LIKE '%${term}%'`, which still needs binding (and watch out for `%` and `_` in the term).
- Second-order injection from stored fields.
- GraphQL resolvers that build SQL by concatenation.
- Assuming a cast to `int` is enough protection for a string column.
- Forgetting other injection types, like spreadsheet formulas in exported CSVs, which need their own defence.

## Where these defences stop

Prepared statements don't defend against XSS. If you need a user-defined query language, use a real parser and a safe compiler from its syntax tree to SQL, not string glue. NoSQL databases have their own injection, through query operators. An allow-list is pointless if it contains every column, including secret ones. Never "sanitise" SQL with regular expressions. And for analytics, a BI tool with its own permissions may be safer than ad-hoc SQL from your app.
