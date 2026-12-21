# Migrations

How the Remix apps' migrations are laid out, run and written is the server kit's
[docs/migrations.md](../../../packages/server-kit/docs/migrations.md), which binds Publikace
whole. This page keeps what is Publikace's own and where each section went, since applied
migrations cite this file by its path.

## Publikace's own

- The migrations are in `db/migrations`; `MIGRATIONS_DIRECTORY` in `app/data/database.server.ts`
  names the folder.
- `createPublikace` (`app/publikace.server.ts`) migrates before the first request.
- The file is `DATABASE_PATH`, `./db/publikace.sqlite` by default, for the app and for
  `remix db` alike (`remix.json`).
- `pnpm db:types`, `db:down` and `db:rebuild` are `scripts/schema.ts` over the server kit's
  commands. `db:types` writes `app/data/schema.generated.ts`, the one file `.oxlintrc.json` sets no
  length for, since it grows with the tables.

## Where they live, Who runs them, An applied migration is never edited

The kit's document, the sections of the same names.

## Writing the SQL

The kit's document, § Writing the SQL. `app/data/schema-conventions.server.test.ts` holds the
schema to it.

## Rebuilding a table

The kit's document, § Rebuilding a table. `20261203120000_artwork_groups` and
`20261211120000_cuid_row_ids` are Publikace's examples.
