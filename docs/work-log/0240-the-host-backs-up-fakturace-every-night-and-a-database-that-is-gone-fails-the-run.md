# 0240. The host backs up Fakturace every night, and a database that is gone fails the run

- Date: 2026-12-29
- Issues: #1953, a part of #1603

## Context

The host backs up every app's database four times a year and before a deploy with a migration, and Fly
keeps daily snapshots of the volume for 5 days. An app loses at most a quarter of what people can enter
again. Fakturace holds the association's books: a number given out, a payment, what a customer was sent.

Fakturace had a nightly backup of its own, from a loop in its process through
`SCRIPT__Drive__Database_Backup`. It ran only while the app did, so not behind the release gate, and
the screen that showed its state was one somebody had to open. The plan of #1603 was to replace it with
the host's backup as it stood, which would have been a step back.

An old copy is also more dangerous here than in the other apps. It gives the numbers of the invoices it
does not know out again, and within a minute the overdue jobs issue the standing orders' invoices a
second time and rewrite the accountant's spreadsheet without the first ones.

## Outcome

- **The host backs up Fakturace alone every night** (`.github/workflows/backup-nightly.yml`), by the
  script that backs up every app, with a copy kept 35 days under `db/fakturace-nightly-`. It needs the
  machine, not the app. The common backup has Fakturace too, kept 2 years like the rest.
- **35 days** is a month-end and the days after it, when a mistake in the books shows.
- **A missing database is a warning until the first nightly copy exists, and a failed run after it.** The
  schedule runs from `dev` before the app has ever started in production, and a run that always
  skipped a missing file would say nothing the night the file is gone.
- **A deletion that fails fails the run**, unlike in the common backup, since 35 days is what the app's
  security document says about customers. The run lists and deletes keys of its own exact shape only.
- **The app has no backup**, and no screen of one. GitHub's e-mail says when a night failed.
- **A restore copies the accountant's spreadsheet first, and one command restores the database, raises
  the numbers and pauses the standing orders**, which a person switches on again one by one.
- `object-store get` downloads a copy on the machine, so trying a restore takes no customer off it.

## What follows

- [\_manual-database-backup.md](../_manual-database-backup.md) and
  [\_manual-database-restore.md](../_manual-database-restore.md) have the steps.
- A database that was emptied, not lost, is copied without a word. It has to be noticed within 35 days.
- Another app whose data nobody can enter again would get the same: its own prefix and its own rule for
  a missing database, once there are two of them written as one.

## Turned down

- **A nightly backup of every app**: their copies hold people whose deletion the apps promise, and a
  loss there is entered again.
- **The backup as a recorded job of the app**: it would stop with the app, and behind the gate it would
  not run at all.
- **Keeping the copies on Drive**: a second place with every customer, which nothing deletes from.
