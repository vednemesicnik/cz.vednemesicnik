# 0165. The Remix apps' SQLite conventions live in the server kit, and a test holds every schema to them

- Date: 2026-12-17
- Issues: #1536, #1537

## Context

Log 0097 made Publikace key every row by a CUID, and wrote the rule into
`apps/publikace/docs/migrations.md` § Writing the SQL. The guides of Účty, Schůzky and Portál
cited that document, but only for "a migration that has run is never edited", and all three were
built on `id INTEGER PRIMARY KEY` anyway (the audit in #1536): an ID reused after the newest row
is deleted, an ID that counts the rows, and `ORDER BY id` as the order of writing. The rule sat in
one app's document, the pre-PR review reads a diff against the guide of the app it touches, and
no test read a schema.

## Outcome

**The conventions sit beside the code that keeps them.** `packages/server-kit/docs/migrations.md`
holds the whole of how a Remix app's migrations are laid out, run and written and how a table is
rebuilt, and every app's guide says it binds the app whole. Publikace's `docs/migrations.md`
keeps only its defaults and a pointer per section, because applied migrations cite it by path.
`newKey()`, `newRowId()`, `isRowId()` and `isFormKey()` moved into the kit
(`key.server.ts`, `row-id.server.ts`) with `@paralleldrive/cuid2`, and `rowIdParam()` reads a
row's ID from an address in Settings.

**A test reads each schema.** `schemaDepartures(database)` (`schema-conventions.server.ts`)
lists every table that is not `STRICT`, every key of one column that is not `TEXT` but a
one-row table's `id` with `CHECK (id = 1)`, every reference not `TEXT` (a `REFERENCES` column, or
one named `id` or `*_id`), and every `is_`/`are_`/`has_`/`can_`/`keeps_` column that is not
`INTEGER NOT NULL` with `CHECK (x IN (0, 1))`. Publikace's and Portál's
`app/data/schema-conventions.server.test.ts` migrate a database in memory and expect none.

**Portál was converted first**, while no production database held its tables:
`20261220120000_cuid_row_ids` rebuilds its five counted tables as Publikace's migration did,
without triggers to drop, and its stores, actions and tests take string IDs.

## What follows

Účty (#1538) and Schůzky (#1539) convert their production databases and add the schema test;
#1539 also deletes the kit's `idParam()`, which only Schůzky still calls. A new Remix app copies
the schema test with its first migration. A rule the test cannot read off a schema (`IF NOT
EXISTS`, stamps with milliseconds, `newKey()` over `randomUUID()`) still holds only by review;
a check for one of those is a reason to extend `schemaDepartures()`.

## Turned down

- **Moving § Writing the SQL and § Rebuilding a table only**, as #1537 first said: the other
  sections are the kit's `migrateDatabase()` and `remix db` too, and a guide pointing at two
  documents for one subject is how the rule was missed.
- **Re-export shims in Publikace's `app/data/`**: two paths to one function, and nothing of
  Publikace's own in them.
- **Changing `idParam()` to return a CUID**: Schůzky would break until #1539; a second function
  for the converted apps keeps each part landing green.
- **A check by declared `REFERENCES` only**: a reference without a constraint (Publikace's
  `record_marks.issue_id`) would pass as an integer.
