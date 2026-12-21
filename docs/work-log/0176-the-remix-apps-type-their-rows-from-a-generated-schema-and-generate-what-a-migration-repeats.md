# 0176. The Remix apps type their rows from a schema generated out of their migrations, generate what a migration repeats, and the finished web leaves Prisma

- Date: 2026-12-20
- Issues: #1575, #1576, #1580, #1577, #1578, #1579, #1608

## Context

Publikace, Žádosti, Schůzky and Portál read every query result from `remix/data-table`'s
`db.exec(sql`…`)` as `Record<string, unknown>` and map it column by column (about 700 `row['…']`
reads), write each type beside its SQL with nothing holding the two together, write every
migration, its `down.sql` and every table rebuild by hand, set test rows up with `INSERT`s and
have nothing to look at a database with (epic #1575). A wrong column name gives the wrong value
rather than an error.

#1576 tried every option of the epic on Portál's `links` and `sections` stores, its six
migrations and its suites, on a throwaway branch that was never merged and is deleted; what it
measured is in § Measurements. Each store prototype ran Portál's own suites unchanged, 20 of 20
each. Two probes ran against every option: a misspelled
column in a mapping, and a migration renaming `links.label` and making `sections.keeps_content`
nullable.

- **Lines are not where the options differ.** Portál's stores are mostly rules: the builders add
  8–36 % once formatted, typed functions from SQL remove 20 %, a typed row reader about none.
- **Where a mistake fails is.** Today the misspelled column moved a link into _Pro všechny_ and six
  tests failed on wrong data. A row reader fails the suite naming `links.sectionid`; every typed
  option fails the typecheck at the line. A renamed column fails today only where a test writes
  the row. Types generated from the migrated schema fail the typecheck at each line that reads
  the old name or the old nullability, once regenerated, and a test fails until they are.
- **`node:sqlite` describes a query without a native module.** `StatementSync.columns()` gives each
  result column's table, column and declared type, and `prepare()` on the migrated schema rejects
  a column it lacks.

The web (#1608, log 0173) runs Prisma 7.10 with `@prisma/adapter-better-sqlite3`: 31 models, 50
migrations, 89 `DateTime` fields stored as 29-character text with an offset (`…+00:00`), not the
24-character `stamp()` the Remix apps write, and possibly integer milliseconds where Prisma's
old native engine wrote them, which production's rows are to be counted for with `typeof()`
before any move. Log 0173 kept Prisma for both halves of the web during its rewrite and left the
finished web to this issue.

## Outcome

- **Results and queries: `table()` descriptions generated from the migrated schema, queried
  through `remix/data-table`.** A script in `packages/server-kit` migrates an empty database and
  writes each app's `table()` descriptions and row types from `PRAGMA table_xinfo` and the
  conventions' `CHECK` lists (a 0/1 `CHECK` is a boolean). The file is checked in, and a test
  fails while it differs from the migrations. Stores use data-table's typed builder and CRUD
  (`find`, `create`, `update`, `query(…).where(…)`) and keep `sql` where those fall short (`rowid`
  order, `version + 1`, aggregates); a raw result is read through a typed row reader in the kit
  that fails naming the column. Writes stay inside `oneAtATime` (log 0113).
- **Migrations: `up.sql` is written by hand and stays the schema's one source.** The kit generates
  the rest for review and commit: a `down.sql` from the difference between the schemas before
  and after `up.sql`, and the whole of a table rebuild (`migrations.md` § Rebuilding a table)
  from the new `CREATE TABLE`s and the ID maps. A test in every app takes each migration up and
  down and expects the schema back.
- **Tests: typed rows through the generated tables, and one migration-test scaffold.** A test sets
  a row up with `database.create(<table>, …)`, typed by the generated file. Migration tests,
  which seed a schema no longer current, share the kit's `up`, `down`, `counts` and `holds()`
  (`foreign_key_check`, `integrity_check`, foreign keys on) instead of 12 copies.
- **Browsing: Prisma Studio, already in the workspace through the web.** `prisma studio --url
  file:///<path>` opens a Remix app's file without a Prisma schema; production goes the way of the
  web's `prisma:studio:prod` (`fly ssh`, `fly proxy`). `sqlite3` in the image stays the fallback.
  Studio can write, around an app's write queue.
- **The web: Prisma for the transition (log 0173), then the shared approach.** Once the public site
  is rewritten, the web moves to the same data layer: a baseline migration from `prisma migrate
  diff --from-empty`, its journal row written on production, then a rebuild of every table to
  `STRICT` with each date converted to `stamp()`, which the rebuild generator writes most of.
  `better-sqlite3`, the generated client and the Prisma override (#1180) go with it.

These were decided with the user on 20 December 2026; tests and browsing on the agent's recommendation,
at the user's request.

## What follows

- #1580 switches Portál first and puts the generators, the row reader and the scaffold into
  `packages/server-kit` with their own tests; #1577 (Žádosti), #1578 (Schůzky) and #1579
  (Publikace) follow on them. Existing migrations are never edited; generated `down.sql` applies
  to new ones.
- `packages/server-kit/docs/migrations.md` changes with #1580: how a `down.sql` and a rebuild are
  generated and reviewed, and the round-trip test.
- A generated `down.sql` knows the schema, not the data: when `up.sql` translates values (an ID
  map, a JSON key), the generated file is the frame to edit, as Portál's `cuid_row_ids` showed.
- Prisma Studio leaves the workspace when the web leaves Prisma. What browses the Remix apps'
  files then is a question for that issue.
- Reasons to revisit: data-table gaining a schema-to-`table()` generator or column expressions in
  updates; Drizzle's `node:sqlite` driver leaving its release candidate with `STRICT` tables;
  Prisma 8's SQLite target leaving early access without a native module.

## Turned down

- **Typed functions generated from named SQL queries** (sqlc's approach, prototyped over
  `StatementSync.columns()`): it keeps SQL as written and catches a renamed column at generation,
  but SQLite gives no parameter types (written by hand in a comment), an expression needs an
  annotation, a query with an optional filter or an `IN` list cannot be one file entry, and it is
  a generator of our own to keep. sqlc itself: its TypeScript plugin's last release is v0.1.3 of
  2 January 2024, beta, `better-sqlite3` only.
- **A typed row reader alone**: the least change, but it fails only when a test runs the path and
  nothing reaches the typecheck. It stays, for raw `sql` results.
- **Kysely**: `node:sqlite` only through a dialect by one maintainer (`kysely-sqlite` 0.2.0, about
  170 downloads a week), kysely-codegen introspects SQLite only through `better-sqlite3`, the most
  lines of all (+36 %), and a second transaction API beside data-table's.
- **Drizzle**: `drizzle-orm/node-sqlite` exists only in 1.0.0-rc.6; its transactions must be
  synchronous, which the apps' asynchronous stores cannot be without rewriting every store at
  once; no `STRICT` tables; 10 MB.
- **Prisma for the Remix apps**: no `node:sqlite` adapter in 7 (a native `better-sqlite3` on a
  second connection, outside the write queue) and a generated client; Prisma 8 is 8.0.0-rc.45 with
  SQLite in early access.
- **Migrations generated from a schema declared in code**: drizzle-kit's output had three
  departures from `schemaDepartures()` (no `STRICT`, a boolean without its `CHECK`), and Prisma's
  `db pull` → `migrate diff` round trip lost `STRICT` and the `CHECK` too. Atlas declares `strict`
  but keeps the schema in HCL beside the SQL and is a binary; it was not run.
- **The web keeping Prisma for good**: two data layers in one repository for good, a native module
  and a generated client; Prisma 8 replaces `schema.prisma` anyway.

## Measurements

Taken on 20 December 2026 on Portál, with Node 26.5 and remix 3.4.0 (`@remix-run/data-table` 1.2.0).

**Results and queries.** Code lines of the `links` and `sections` stores after `oxfmt`, without the
types and docs every option shares. The typo is `row['sectionid']` for `section_id`; the changed
columns are `links.label` renamed to `title` and `sections.keeps_content` made nullable.

| Option | Store lines | Shared code | The typo | The changed columns |
| --- | --- | --- | --- | --- |
| As it was | 142 + 105 | none | 6 tests fail on wrong data | only where a test writes the row |
| Typed row reader | 139 + 107 | 72 | 10 tests fail, naming the column | as it was |
| data-table, `table()` by hand | 151 + 116 | 27 | typecheck | suite only; the description drifts silently |
| **data-table, `table()` generated** | 151 + 116 | 70, and 72 generated | typecheck | freshness test, then typecheck at each line |
| Functions generated from named SQL | 116 + 82 | 120, 24 of SQL and its parameter lines, 372 generated | typecheck | the generator refuses the query, then typecheck |
| Kysely 0.29.10, `kysely-sqlite` 0.2.0 | 180 + 156 | 37 | typecheck | suite only |
| Drizzle 1.0.0-rc.6 | 168 + 129 | 33 | typecheck | suite only |

**Migrations.** Portál's six had 321 lines of `up.sql` and 205 of `down.sql`.

- The generated `down.sql` gave the schema back exactly for five. `cuid_row_ids` came back on an empty
  database and failed with `datatype mismatch` on one with rows, since CUIDs cannot be turned back
  into the counted IDs; the one written by hand renumbers by `rowid`.
- The rebuild generator wrote `cuid_row_ids` from 46 lines (five new `CREATE TABLE`s and a three-line
  ID map): 93 lines against 143 by hand, with the same schema and the same rows.

**Tests.** The four apps' tests held 226 `INSERT`s by hand (Publikace 76, Schůzky 76, Žádosti 56,
Portál 18). 161 of them seed the old schema of a migration test, which no type of today's schema
fits, so the scaffold saves the copied helpers and not the seeding: Portál's CUID test went from 149
lines to 140.

**Browsing.** `prisma studio` refuses a `file:` address without `//`. Drizzle Studio (its interface is
served from `local.drizzle.studio` and needs a Drizzle config), Datasette and sqlite-web (both
Python) were not tried.
