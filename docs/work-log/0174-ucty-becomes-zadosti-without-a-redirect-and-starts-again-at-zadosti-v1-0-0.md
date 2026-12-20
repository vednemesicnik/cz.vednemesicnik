# 0174. Účty becomes Žádosti with no redirect from its old host, and its versions start again at `zadosti-v1.0.0`

- Date: 2026-12-20
- Issues: #1585, epic #1584

## Context

Účty is to hold every request of the association (#1584), but its name, folder, host and
variables said _accounts_. #1585 renames it with no change of behaviour: `apps/zadosti`, package
`zadosti`, `zadosti.vednemesicnik.cz`, the `ZADOSTI_` prefix, the CI jobs `zadosti-*`. The issue
asked for `ucty.vednemesicnik.cz` to answer a permanent redirect, so that links in e-mails
already sent keep working. It also assumed sessions would survive, though cookies belong to
their host and cannot.

## Outcome

- **No redirect.** Nobody reached Účty through a link that is still worth keeping, so the old
  host answers 404 like any host nobody serves. Its CNAME, its Fly certificate and its OAuth
  redirect URI go after the deploy. A redirect was built first and taken out in the same branch.
- **The data moves at the machine's start.** `scripts/docker-entry-point-fly.sh` renames
  `/data/ucty.sqlite` (with `-wal` and `-shm`) to `ZADOSTI_DATABASE_PATH` when the old file
  exists and the new one does not. Nothing is moved by hand and no write is lost in between.
- **Sessions do not survive.** The administrator signs in again, and an applicant halfway
  through the code starts over.
- **The deploy backs the file up under its old name.** The pre-migration backup runs on the old
  machine, which knows the database only as `UCTY_DATABASE_PATH`, so the backup script falls back to
  it. A rollback across this deploy has to move the file back by hand, and set the `UCTY_` secrets again if they are gone (`docs/_deploy-to-fly.md`).
- **The secrets are copied on the machine.** The values of the `UCTY_` secrets, named one by one
  (never every `UCTY_` variable, since the image's own `UCTY_APP_ORIGIN` or `UCTY_DATABASE_PATH`
  would then override the new ones), are piped from the running machine into
  `fly secrets import --stage` under `ZADOSTI_`, so nobody sees them. The old ones are unset after
  the deploy.
- **E-mail keys start again too.** The idempotency keys are now prefixed `zadosti-`, so a decision
  e-mail lost before the deploy and sent again after it could arrive twice. Účty had no traffic
  worth guarding, so the keys were not kept.
- **Versions start again at `zadosti-v1.0.0`**, after `ucty-v1.0.0` to `ucty-v1.4.0`. The
  release script names a first version 1.0.0, and carrying 1.5.0 over would need an alias in
  the script for nothing anybody reads. The old tags and Releases stay as history.
- **The app's name follows the copywriter.** _Žádosti_ names the app where a reader looks for
  the app: the panel, the title, the manual's footer, the sender _Žádosti Vedneměsíčník_.
  _aplikace Žádosti_ is used where the name could be read as requests, and _Žádosti o účet_
  names the list, its panel item and its link back.
- **History keeps `ucty`.** The work log, dated reviews, migrations that have run, the backup
  pruning of old `db/ucty-backup-*` keys and the one-time move all keep the old name.

## What follows

The entry point's move can go once production runs on `/data/zadosti.sqlite`, and so can the
pruning of `db/ucty-backup-*` once those keys have aged out. A later request type will need
the list's name _Žádosti o účet_ to stay true. The app's state is in
[apps/zadosti/docs/architecture.md](../../apps/zadosti/docs/architecture.md).

## Turned down

- **A 308 from `ucty.vednemesicnik.cz` keeping path and query**: built, then dropped, because
  nothing that matters links to the old host.
- **Continuing at `zadosti-v1.5.0`**: it changes nothing for a user and needs a predecessor
  alias in `scripts/release-version.ts`.
- **Moving the database by hand during the deploy**: there would be a window in which writes
  go to the old file and are lost.
