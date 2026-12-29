# Migrations

How every Remix app of the repository (Publikace, Žádosti, Schůzky, Portál, Úkoly, Fakturace) shapes and changes its
SQLite database. It binds each of them whole: an app's guide adds only its own defaults, the
file its database is opened from and the name of its `create<App>`.

The schema of an app's database is the SQL in its `db/migrations`, applied in order by
`remix/data-table`. Nothing else creates or changes a table; the runner adds only its own
journal.

## Where they live

Each migration is a directory `db/migrations/<id>_<name>/` with:

- `up.sql`, required: the change;
- `down.sql`, optional: what undoes it. Without one the migration cannot be rolled back. This
  repository has one for every migration, generated from `up.sql` (§ Writing `down.sql`).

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
  run. It knows only the migrations of the folder it reads: in an older checkout or image, `--step`
  passes over the newer ones in the journal and reverts that folder's own, with their data, while
  `--to` refuses a name the folder does not have. Production is rolled back with `--to`, as
  [\_deploy-to-fly.md](../../../docs/_deploy-to-fly.md#rolling-back) says.

**The suite.** The tests open `:memory:` databases and migrate them the same way, so a
migration that does not run fails `pnpm test`. Each app's
`app/data/schema-conventions.server.test.ts` also holds the migrated schema to § Writing the SQL
with `schemaDepartures()` (`schema-conventions.server.ts` here), and finds no departure in any
app.

## A new migration, step by step

`up.sql` is written by hand and is the schema's one source; the rest is generated from it. In the
app's folder:

1. write `db/migrations/<id>_<name>/up.sql` as § Writing the SQL says; for a table that has to be
   rebuilt, write only its new `CREATE TABLE` and run `pnpm db:rebuild` (§ Rebuilding a table);
2. `pnpm db:down` writes its `down.sql`;
3. `pnpm db:types` writes `app/data/schema.generated.ts`, and `pnpm typecheck` then names what
   goes through the generated tables and no longer fits them. Two things only the suite tells: a
   column named inside SQL, and a new required column that a `create` or an `upsert` leaves out,
   since both take a part of a row;
4. read what was generated, answer each `-- Check:` line and take the line out;
5. commit all of it together.

The commands take the newest migration, or the one named: `pnpm db:down <id>_<name>`. They work
on databases in memory and never open the app's file. Every Remix app has them; a new one
gets them with a `scripts/schema.ts` that calls `runSchemaCommand()` (`migrations/command.server.ts` here).

**What the generated tables are for.** `schema.generated.ts` holds one `table()` of
`remix/data-table` for each table and the type of its row, read off the migrated schema: a
nullable column by its missing `NOT NULL`, a boolean by its `CHECK (x IN (0, 1))`, a list by its
`CHECK (x IN ('…', '…'))`, the bytes of a `BLOB` as a `Uint8Array`. A store queries through them (`find`, `create`, `update`,
`query(…).where(…)`), so a column that is renamed or changes its type fails the typecheck. SQL
stays where the builder has no words for a query, such as `ORDER BY rowid` or a table joined
twice, and its rows are read by `row-reader.server.ts` here, never column by column from an
untyped row: `readTableRows(table, result)` for a `SELECT *`, `readRow(source, row)` for anything
else. Both refuse a missing column or a value of another kind by the name of its column.

**What holds it together.** Two tests in each app that has the commands:
`app/data/schema-generated.server.test.ts` fails while the file differs from what the migrations
make, and `app/data/migrations-round-trip.server.test.ts` takes every migration up and down and
expects the schema back (`roundTripDepartures()`).

## An applied migration is never edited

The journal, the table `data_table_migrations`, records each applied migration with a sha256 of
its `up.sql`. Before every run, both the app and `remix db` compare it with the files and refuse
the database when an applied `up.sql` has changed, or, unless the run is a rollback, when an applied
migration's directory is gone.
The app then does not start until the files match the journal again.

**So an app does not start on an image older than its database**, even when the newer migration only
adds: the host answers 503 for it. That is on purpose, because older code can write rows the newer
code does not expect
([log 0201](../../../docs/work-log/0201-a-remix-app-refuses-a-newer-database-and-a-rollback-reverts-the-migrations-first.md)).
A rollback reverts the release's migrations first, so a `down.sql` is written to be run in production.

A change to the schema is therefore a new migration, never an edit of an old one. The one
exception is a migration that has not left its branch: roll it back locally with
`pnpm db:rollback`, edit it, migrate again. Once it is on `dev`, other databases have run it,
and the pre-commit hook refuses a change of its `up.sql` (`scripts/check-migrations.ts`).

A migration on `dev` that fails to apply everywhere has run nowhere, and a new one after it cannot
help. That one is mended in place, once a person has confirmed no database's journal has it:
`LEFTHOOK_EXCLUDE=migrations git commit` leaves out that check alone.

## Writing the SQL

`schemaDepartures()` checks the four rules it can read off a migrated schema (`STRICT`, the
primary key, a reference, a boolean); the rest hold by review.

- **Plain `CREATE TABLE` / `ALTER TABLE`**, without `IF NOT EXISTS`: the journal decides
  whether a migration has run, and a statement that quietly skips an existing table hides a
  journal that disagrees with the schema.
- **`STRICT` tables**, so a column holds only its declared type: `TEXT`, `INTEGER`, `REAL` for a
  number that may have a fraction, or `BLOB` for a few small files whose rows are the only place
  they are kept. `pnpm db:types` refuses `ANY`.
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
  its row was written: the order of writing is `ORDER BY rowid`, never by the ID. SQLite
  promises to keep the rowid through a `VACUUM` only for an `INTEGER PRIMARY KEY`; in fact it
  renumbers only a table with no index, which a table with a `TEXT` key never is. So a file is
  `VACUUM`ed only where deleted data must not stay in it, by `eraseDeletedRows` and by
  `scripts/backup-database.sh`, and a test of each holds that the rowids stay.
- **Every other key is a CUID too**: a form key, a run key, a Drive tag or a multipart boundary
  comes from `newKey()` (`key.server.ts` here), which `newRowId()` calls, and nothing is made
  with `crypto.randomUUID()`. A form key a page sends passes `isFormKey()`.

Publikace's `db/migrations/20261117120000_access_and_sessions/up.sql` shows all of it but a
foreign key and the CUIDs, with a comment above each table saying what a row is.

## Writing `down.sql`

`pnpm db:down` compares the schema before `up.sql` and after it and writes what leads back: what
was made is dropped, what was dropped is made again, an added column goes with `DROP COLUMN`, and a
table SQLite cannot change back in place is rebuilt, every row with its `rowid`. It never
overwrites a `down.sql`; delete one to have it written again.

It reads schemas, not intentions, so a renamed column looks to it like one dropped and another
added, and a renamed table like one gone with its rows and another come back empty. Where the
schemas leave a question, the script says so in a line starting `-- Check:`: a table that comes
back empty, a required column with nothing to copy, a column whose type changed, values that
`up.sql` dropped, and a `CHECK`, a `NOT NULL`, a `UNIQUE` or a reference that rows written since
may break. The round-trip test runs on empty tables and sees none of these, so a `Check:` about
rows is settled in the migration's own test. A migration that changes rows alone gets its
`down.sql` by hand, since the schema stays as it was.

The script is run on a scratch database before it is written, and one that fails or does not bring
the schema back is refused with SQLite's reason.

The runner reads the transaction mode from `up.sql` alone, for both directions. When undoing a
migration rebuilds a table that other rows refer to, `up.sql` therefore has to be out of the
runner's transaction itself, and `pnpm db:down` refuses until it is (§ Rebuilding a table).

## Rebuilding a table

SQLite cannot drop a `NOT NULL` or change a `CHECK` or a column's type in place, so such a change
rebuilds the table: a new table, every row copied, the old one dropped, the new one renamed, and
its indexes and triggers made again, since they go with the old table.

`pnpm db:rebuild` writes that script. Its draft is an `up.sql` with comments saying what changes
and the whole new `CREATE TABLE` of each table to rebuild, under its real name. An index or a trigger
on one of those tables, written in the draft, takes the place of the one of its name; the others are
made again as they were. The command writes the migration over the draft, maps of IDs included,
with the draft's comments gathered at its top. It refuses an `up.sql` that holds anything else, a
rebuild that would fail, and one that changes a table's IDs and leaves out a table that refers to
it. What it cannot know it asks in a `-- Check:` line. A rebuild that also moves values between
tables is finished by hand: Publikace's `20261203120000_artwork_groups` rebuilds `links`,
`artwork_batches` and `artworks` and is the example to read.

The script keeps these rules, and one finished by hand keeps them too:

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
- **A test migrates a seeded database through it** with `tryMigration()`
  (`migrations/migration-trial.server.ts` here): it hands the test a database at the migration
  before, holding the rows given (their references are checked once all are in), with `up()`,
  `down()`, `counts()`, `rows()` and `holds()`, which expects `PRAGMA foreign_key_check` empty,
  `integrity_check` `ok` and the foreign keys on. The test says what the rows are afterwards, that
  the triggers still fire, and that `down.sql` brings the rows back. Portál's `app/data/cuid-row-ids-migration.server.test.ts` does it.
- **Out of the runner's transaction, the journal is written after the script's own `COMMIT`.**
  A process killed between the two leaves the schema changed and the migration unrecorded, and
  the next start fails on the first statement that cannot run twice. `pnpm db:status` then shows
  it `pending` while the tables say otherwise: insert its journal row by hand, with the checksum
  `remix db` reports, rather than editing the migration.

## Browsing a database

Prisma Studio, which the web has installed, opens any app's file: its tables, its rows and a SQL
console. From the root, with the file's whole path:

```sh
file="file://$PWD/apps/portal/db/portal.sqlite"
DATABASE_URL="$file" pnpm --filter web exec prisma studio --url "$file"
```

`--url` is the file Studio opens. `DATABASE_URL` is there only because the web's
`prisma.config.ts` refuses to load without one, and set to the same file it can never lead to the
web's.

**In production** it runs on the machine and is reached through a tunnel, as the web's
[Prisma Studio on production](../../../apps/web/docs/_prisma-studio-on-production.md) says, whose
prerequisites, cleanup and troubleshooting hold here. Only the first command differs, by the
app's file in `/data`:

```sh
fly ssh console --app cz-vednemesicnik --pty -C \
  "sh -c 'cd /srv && HOST=0.0.0.0 pnpm --filter web exec prisma studio --url file:///data/portal.sqlite --port 5555 --browser none'"
```

```sh
fly proxy 5555:5555 --app cz-vednemesicnik
```

**Studio is for reading.** An edit in it is a write by another process: it waits for nobody's turn
in `oneAtATime()`, skips every check of the app's stores, and can make a write of the running app
fail while it holds the file. Take a
[backup](../../../docs/_manual-database-backup.md) before a change that has to be made by hand, and
never change the schema or `data_table_migrations` there.

Without Studio, `sqlite3 -readonly <file>` reads the same file on a developer's machine.
