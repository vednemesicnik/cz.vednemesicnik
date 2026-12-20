# Migrations

How every Remix app of the repository (Publikace, Žádosti, Schůzky, Portál) shapes and changes its
SQLite database. It binds each of them whole: an app's guide adds only its own defaults, the
file its database is opened from and the name of its `create<App>`.

The schema of an app's database is the SQL in its `db/migrations`, applied in order by
`remix/data-table`. Nothing else creates or changes a table; the runner adds only its own
journal.

## Where they live

Each migration is a directory `db/migrations/<id>_<name>/` with:

- `up.sql`, required: the change;
- `down.sql`, optional: what undoes it. Without one the migration cannot be rolled back. This
  repository writes one every time, undoing `up.sql` in reverse order.

The id is digits, here the 14 of `YYYYMMDDHHmmss` at the time the migration is written. Every
id in the directory must be unique and the same length, because migrations run in the order
their ids sort. The name is snake_case and says what the migration does:
`20261117120000_access_and_sessions`.

## Who runs them

**The app, before its first request.** Its `create<App>` (`createPublikace`, `createPortal`, …)
calls `migrateDatabase()` from `database.server.ts` here, through the app's
`app/data/database.server.ts`, which names its directory. It applies every pending migration in
id order, as one batch, before it resolves, so no request meets an old schema. One process on one
machine is the whole deployment, which is what makes migrating at startup safe. SQLite's DDL is
transactional and each migration runs in its own transaction, so an `up.sql` that fails leaves
nothing of itself behind and the app does not start.

**`remix db`, by hand.** Each app's `remix.json` points it at the same directory and the same
file (its `DATABASE_PATH`, or the default its guide names):

- `pnpm db:status` lists every migration as `applied`, `pending`, `drifted` (its `up.sql` no
  longer matches the journal) or `missing` (applied, but its directory is gone);
- `pnpm db:migrate` applies the pending ones without starting the app; `--to <id>_<name>` stops
  after that one;
- `pnpm db:rollback` runs `down.sql` of **the newest applied migration only**; `--step <n>`
  reverts more, `--to <id>_<name>` reverts back through that one, `--dry-run` shows what would
  run.

**The suite.** The tests open `:memory:` databases and migrate them the same way, so a
migration that does not run fails `pnpm test`. Each app's
`app/data/schema-conventions.server.test.ts` also holds the migrated schema to § Writing the SQL
with `schemaDepartures()` (`schema-conventions.server.ts` here), and finds no departure in any
app.

## An applied migration is never edited

The journal, the table `data_table_migrations`, records each applied migration with a sha256 of
its `up.sql`. Before every run, both the app and `remix db` compare it with the files and refuse
the database when an applied `up.sql` has changed or an applied migration's directory is gone.
The app then does not start until the files match the journal again.

A change to the schema is therefore a new migration, never an edit of an old one. The one
exception is a migration that has not left its branch: roll it back locally with
`pnpm db:rollback`, edit it, migrate again. Once it is on `dev`, other databases have run it.

## Writing the SQL

`schemaDepartures()` checks the four rules it can read off a migrated schema (`STRICT`, the
primary key, a reference, a boolean); the rest hold by review.

- **Plain `CREATE TABLE` / `ALTER TABLE`**, without `IF NOT EXISTS`: the journal decides
  whether a migration has run, and a statement that quietly skips an existing table hides a
  journal that disagrees with the schema.
- **`STRICT` tables**, so a column holds only its declared type (`INTEGER`, `REAL`, `TEXT`,
  `BLOB`, `ANY`).
- **A boolean is `INTEGER NOT NULL` with `CHECK (x IN (0, 1))`**, named as a question (`is_`,
  `are_`, `has_`, `can_`, `keeps_`).
- **A time is UTC ISO 8601 text with milliseconds** (`2026-11-17T08:12:00.000Z`, `stamp()` from
  `stamp.ts` here), always the same length, so comparing two as text orders them in time. A
  wall-clock time the app means on the Prague clock, such as a date to vote on, is not an instant
  and is not `stamp()`ed: it is `Temporal.PlainDateTime` text to the minute
  (`2026-12-10T18:00`), as Schůzky's `slots.starts_at` and `calendar_events.starts_at` are.
- **Foreign keys hold** because the app turns them on for its connection (`openDatabase` sets
  `PRAGMA foreign_keys = ON`) and `remix.json` sets `foreignKeys: true` for `remix db`. SQLite
  leaves them off otherwise, so a `REFERENCES` is enforced only by those two.
- **A row's ID is a CUID**: `id TEXT PRIMARY KEY NOT NULL`, made by the app with `newRowId()`
  (`row-id.server.ts` here) and passed in the `INSERT`, never by SQLite, so a row without one is
  refused. A column that refers to a row is `TEXT`, and so is every column named `id` or `*_id`.
  An ID read from an address, a form or a payload passes `isRowId()` (`rowIdParam()` for an
  address in Settings) or is answered as an ID no row has. A table of one row keeps
  `id INTEGER PRIMARY KEY CHECK (id = 1)`, which counts nothing. A CUID says nothing about when
  its row was written: the order of writing is `ORDER BY rowid`, never by the ID. So the file is
  never `VACUUM`ed, which may renumber the rowid of a table without an `INTEGER PRIMARY KEY`; a
  backup with `.backup` copies the pages and keeps it.
- **Every other key is a CUID too**: a form key, a run key, a Drive tag or a multipart boundary
  comes from `newKey()` (`key.server.ts` here), which `newRowId()` calls, and nothing is made
  with `crypto.randomUUID()`. A form key a page sends passes `isFormKey()`.

Publikace's `db/migrations/20261117120000_access_and_sessions/up.sql` shows all of it but a
foreign key and the CUIDs, with a comment above each table saying what a row is.

## Rebuilding a table

SQLite cannot drop a `NOT NULL` or change a `CHECK` or a column's type in place, so such a change
rebuilds the table: a new table, every row copied, the old one dropped, the new one renamed, and
its indexes and triggers made again, since they go with the old table. Publikace's
`20261203120000_artwork_groups` rebuilds `links`, `artwork_batches` and `artworks` this way and is
the example to copy.

- **The runner's transaction is turned off** with `-- data-table/transaction: none`, because
  `PRAGMA foreign_keys` changes nothing inside a transaction. With foreign keys on, dropping a
  table that rows refer to would delete or refuse them.
- **The script keeps its own frame**: `PRAGMA foreign_keys = OFF; BEGIN;` at the top, `COMMIT;
  PRAGMA foreign_keys = ON;` at the bottom. It lands whole or not at all, and the keys are on
  again for the app.
- **One table at a time.** A rename makes SQLite read every trigger again, and a trigger that
  names a table dropped and not yet renamed fails it. A migration that rebuilds many tables drops
  every trigger first and makes them again last.
- **IDs that change type go through a map per table**, from the old ID to the new one, and every
  reference is translated through it; rows already there get `c` and 23 random hex digits from
  SQL, which `isRowId()` accepts. The rows are copied in their old ID order, so `ORDER BY rowid`
  keeps the order of writing, and `down.sql` numbers them again by `rowid` (Schůzky's gives its
  notices back the ID their stored e-mail key carries). Publikace's
  `20261211120000_cuid_row_ids` (with triggers), Portál's `20261220120000_cuid_row_ids` and
  Schůzky's `20261225120000_cuid_row_ids` (without) do it. When something outside the table holds
  a row's old number, the copy sets `rowid` to it, and every later rebuild of that table copies
  `rowid` too: Žádosti's `20261221120000_cuid_row_ids` does, because its decision e-mail's key names
  the request by it. Schůzky's keeps such a key as data instead, in `notices.mail_key`. An ID kept
  inside JSON goes through the map too: Schůzky's translates the slot IDs that key
  `pending_votes.choices`.
- **A test migrates a seeded database through it**: the rows the old tables held, then
  `PRAGMA foreign_key_check` empty, `integrity_check` `ok`, and the triggers still firing; and
  it rolls back with `down.sql`. Publikace's `app/data/artwork-groups-migration.server.test.ts`
  and `app/data/cuid-row-ids-migration.server.test.ts` in every Remix app do it.
- **Out of the runner's transaction, the journal is written after the script's own `COMMIT`.**
  A process killed between the two leaves the schema changed and the migration unrecorded, and
  the next start fails on the first statement that cannot run twice. `pnpm db:status` then shows
  it `pending` while the tables say otherwise: insert its journal row by hand, with the checksum
  `remix db` reports, rather than editing the migration.
