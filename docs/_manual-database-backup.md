# Manual database backup

Next to the automatic snapshots, taken by Fly.io every 24 hours, stored for 5 days, it could be useful to manually back up the database to a local machine or another cloud storage. 
SQLite database is a single file, so it is easy to copy it to another location.

> **Important:** neither image binaries nor issue PDFs live in the database anymore —
> both are written to and served only from the object store. The database holds just
> the rows that reference them, so a full backup covers the database **and** the object
> stores.
> - **Volume driver (`STORE_DRIVER=volume`):** image variants live under
>   `/data/images` and store-backed PDFs under `/data/pdfs` on the Fly volume — the
>   only copy of that data — so a database backup alone is **not** complete; back up
>   the object stores as well (see
>   [Backing up the object stores](#backing-up-the-object-stores-volume-driver)).
> - **Tigris driver (`STORE_DRIVER=tigris`):** the bucket provides durability for
>   both images (`images/`) and PDFs (`pdfs/`), so a database backup does not need to
>   include store-backed data (see [After migrating to Tigris](#after-migrating-to-tigris)).

Both backups below stream out over a **raw `ssh` session tunnelled through `fly
proxy`**. This is a clean binary channel over a stable TCP tunnel — unlike streaming
through `fly ssh console`, where CLI noise (for example the harmless `Metrics token
unavailable` warning) shares the connection and a brief tunnel hiccup can silently
truncate the output.

> **Why not `fly ssh sftp get`?** SFTP runs over an extra protocol layer on top of the
> WireGuard tunnel and is painfully slow. Streaming straight to stdout over raw `ssh`
> bypasses that layer.

## Setup (do this once per session)

### 1. Issue an SSH certificate into your agent (valid 24h)

`fly ssh issue` works at the **organization** level, so it takes an org slug, not
`--app`. Run `fly orgs list` to find the slug.

```shell
fly ssh issue --agent -o <your-org-slug>
```

The default `--username` is `root,fly`, so connecting as `root` below just works.

### 2. Open the proxy (leave running in one terminal)

```shell
fly proxy 10022:22 --app cz-vednemesicnik
```

All streaming commands below run in a **second** terminal while the proxy stays up.
The `-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null` flags skip host-key
prompts, since the container's host key rotates between deploys.

## How to manually back up the database

`sqlite3 .backup` needs a destination file, so the snapshot is written to a temp path
inside the container, streamed out gzipped, and the temp file is removed — all in one
command.

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$DATABASE_URL\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > cz-vednemesicnik-backup-$(date +%Y-%m-%d).db.gz
```

Publikace's database is its own file on the same volume, `$PUBLIKACE_DATABASE_PATH`
(`/data/publikace.sqlite`); the same command with that variable backs it up:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$PUBLIKACE_DATABASE_PATH\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > publikace-backup-$(date +%Y-%m-%d).db.gz
```

Žádosti's is a third file, `$ZADOSTI_DATABASE_PATH` (`/data/zadosti.sqlite`). Its donation requests,
enrolments to the newsroom and applications for membership stay out of every backup but Fly's own
snapshots, since their forms promise a deletion that a copy kept for years would undo, so they are
deleted from the copy before it leaves the machine (`char(…)` spells _donation_, _enrolment_ and
_membership_, since the command is already inside single quotes):

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$ZADOSTI_DATABASE_PATH\" \".backup /tmp/backup.db\" && sqlite3 -bail /tmp/backup.db \"PRAGMA foreign_keys = ON; DELETE FROM requests WHERE kind IN (char(100, 111, 110, 97, 116, 105, 111, 110), char(101, 110, 114, 111, 108, 109, 101, 110, 116), char(109, 101, 109, 98, 101, 114, 115, 104, 105, 112)); DELETE FROM request_outcomes; DELETE FROM limit_events; VACUUM;\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > zadosti-backup-$(date +%Y-%m-%d).db.gz
```

Schůzky's is a fourth, `$SCHUZKY_DATABASE_PATH` (`/data/schuzky.sqlite`), the same way:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$SCHUZKY_DATABASE_PATH\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > schuzky-backup-$(date +%Y-%m-%d).db.gz
```

Portál's is a fifth, `$PORTAL_DATABASE_PATH` (`/data/portal.sqlite`), the same way:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$PORTAL_DATABASE_PATH\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > portal-backup-$(date +%Y-%m-%d).db.gz
```

Úkoly's is a sixth, `$UKOLY_DATABASE_PATH` (`/data/ukoly.sqlite`), the same way:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$UKOLY_DATABASE_PATH\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > ukoly-backup-$(date +%Y-%m-%d).db.gz
```

Fakturace's is a seventh, `$FAKTURACE_DATABASE_PATH` (`/data/fakturace.sqlite`), the same way. It holds
the association's customers and invoices, so delete the file once it is not needed:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost \
  "sh -c 'sqlite3 \"\$FAKTURACE_DATABASE_PATH\" \".backup /tmp/backup.db\" && gzip -c /tmp/backup.db && rm -f /tmp/backup.db'" \
  > fakturace-backup-$(date +%Y-%m-%d).db.gz
```

The resulting file lands in your current directory, already named with the current
date. Verify it before trusting it:

```shell
gzip -t cz-vednemesicnik-backup-*.db.gz && echo "OK"
```

## After migrating to Tigris

Once `STORE_DRIVER=tigris` is in effect, backups get both simpler and faster:

- **Images and issue PDFs** are durable in the bucket (under `images/` and `pdfs/`),
  so there is nothing extra to back up — skip the
  [object-store `tar`](#backing-up-the-object-stores-volume-driver) entirely.
  (Optional defense-in-depth: keep a periodic offsite/second-region copy of the
  bucket.)
- **The database** can be pushed straight into object storage from the app machine,
  which has fast egress — instead of streaming it down through the slow WireGuard
  tunnel. Only the small control command rides the tunnel; the payload takes the
  fast link, and you pull it back over plain HTTPS.

Store backups under a sibling prefix in the shared bucket — `s3://$BUCKET_NAME/db/`.
This is safe next to the images: the image store only ever touches its own `images/`
prefix — a seed/reset (`imageStore.delete([''])` in `apps/web/prisma/seed.ts`) wipes just
`images/`, not the whole bucket — so backups under `db/` are never affected. (A
dedicated backups bucket is fine too if you want stricter isolation; just adjust the
paths below.)

The upload runs on the machine with the in-image `object-store` CLI
(`/usr/local/bin/object-store`, over `@aws-sdk`) — the production image ships no
`aws` binary. It reads `$BUCKET_NAME` and the Tigris credentials from the machine
environment, so you pass just the `db/…` key (no `s3://` URL or endpoint flag):

```shell
# Back up into the bucket under db/ (fast egress off the app machine)
fly ssh console --app cz-vednemesicnik -C "sh -c '\
  sqlite3 \"\$DATABASE_URL\" \".backup /tmp/backup.db\" && gzip -f /tmp/backup.db && \
  object-store put /tmp/backup.db.gz \"db/backup-\$(date +%F).db.gz\" && \
  rm -f /tmp/backup.db.gz'"
```

Then pull it locally over HTTPS. `object-store` lives only on the app machine, so
from your workstation use the AWS CLI configured with the same Tigris credentials (or
a temporary presigned URL). List what's there and copy the exact key — don't assume
today's date, since the backup may have been taken on a different day:

```shell
aws s3 ls "s3://$BUCKET_NAME/db/" --endpoint-url https://fly.storage.tigris.dev
aws s3 cp "s3://$BUCKET_NAME/db/backup-<YYYY-MM-DD>.db.gz" . \
  --endpoint-url https://fly.storage.tigris.dev
gzip -t backup-*.db.gz && echo "OK"
```

### Automated backups

The command above is now automated by `scripts/backup-database.sh`, which runs the
same steps on the machine for every database, the web's, Publikace's, Žádosti's, Schůzky's,
Portál's, Úkoly's and Fakturace's
(the same `object-store` upload — see
[`apps/web/scripts/object-store-cli.ts`](../apps/web/scripts/object-store-cli.ts)) and adds a
`gzip -t` integrity check, an upload verification, and retention pruning. Two
workflows call it for every database, and a third for
[Fakturace alone](#the-nightly-backup-of-fakturace):

- **Quarterly** — [`.github/workflows/backup.yml`](../.github/workflows/backup.yml)
  runs on a cron (1st of Jan/Apr/Jul/Oct) and on `workflow_dispatch`.
- **Pre-migration** — [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)
  backs up (with a `-pre-migration` key suffix) before `flyctl deploy` whenever the
  push touches `apps/web/prisma/migrations/**`, `apps/publikace/db/migrations/**`,
  `apps/zadosti/db/migrations/**`, `apps/schuzky/db/migrations/**`,
  `apps/portal/db/migrations/**`, `apps/ukoly/db/migrations/**` or
  `apps/fakturace/db/migrations/**`. All seven apply their migrations at
  machine startup, so this captures the old schema first; a failed backup blocks the deploy. A
  machine with no `PUBLIKACE_DATABASE_PATH`, `ZADOSTI_DATABASE_PATH`, `SCHUZKY_DATABASE_PATH`,
  `PORTAL_DATABASE_PATH`, `UKOLY_DATABASE_PATH` or `FAKTURACE_DATABASE_PATH`, or whose app never started and so has no file yet,
  skips that app with a line rather than failing, so an app's problem never blocks the web's backup.

All three workflows authenticate with a dedicated `FLY_BACKUP_TOKEN` repo secret (an
app-scoped Fly token, e.g. `fly tokens create deploy -a cz-vednemesicnik`) — not
deploy.yml's production-environment token, which is gated to `main` and so is
unavailable to the `schedule` runs, which fire on the default branch.

You can also run it manually (needs the fly CLI and an SSH cert from the setup step):
`pnpm db:backup`, or `pnpm db:backup --nightly` for the nightly run of Fakturace.

Automated keys carry a full timestamp — `db/backup-<YYYY-MM-DD-HHMMSS>.db.gz`, with
a `-pre-migration` suffix for the deploy-time ones (e.g.
`db/backup-2026-07-16-030112-pre-migration.db.gz`). So when locating a backup, `ls` the
prefix and copy the exact key rather than assuming the date-only form the manual
command above produces. Publikace's, Žádosti's, Schůzky's, Portál's, Úkoly's and Fakturace's sit beside them as
`db/publikace-backup-<YYYY-MM-DD-HHMMSS>.db.gz`, `db/zadosti-backup-<YYYY-MM-DD-HHMMSS>.db.gz`,
`db/schuzky-backup-<YYYY-MM-DD-HHMMSS>.db.gz`, `db/portal-backup-<YYYY-MM-DD-HHMMSS>.db.gz`,
`db/ukoly-backup-<YYYY-MM-DD-HHMMSS>.db.gz` and `db/fakturace-backup-<YYYY-MM-DD-HHMMSS>.db.gz`, with the same timestamp as the web's from the same run.

**Donation requests, enrolments and applications for membership are not in Žádosti's backups.** The script deletes them from the temporary
copy (never from the live file) with everything else that names the person, and runs `VACUUM`, so
what they held does not travel in its pages either; `scripts/backup-database.test.ts` holds it. Only Fly's
daily snapshots hold them, for 5 days
([Žádosti's security document](../apps/zadosti/docs/security.md)). The price is that a loss older
than the snapshots brings back every account request but no waiting donation request, no enrolment and
no application for membership: those people have to ask again. The signed declarations are files in
`/data/zadosti-scans`, which no backup copies either.

**Retention:** the script prunes `db/` backups older than **2 years** after each
successful upload — a handful of objects at a time, so everything within the window is
kept. The nightly copies of Fakturace are not among them: their own run deletes them after 35 days. Backups under `db/` are isolated from the image-store lifecycle by prefix. To
restore one, see [`_manual-database-restore.md`](./_manual-database-restore.md).

### The nightly backup of Fakturace

[`.github/workflows/backup-nightly.yml`](../.github/workflows/backup-nightly.yml) backs up Fakturace's
database alone every night at 1:23 UTC, and on `workflow_dispatch`, with the same script
(`--nightly`) and the same steps
([why](work-log/0240-the-host-backs-up-fakturace-every-night-and-a-database-that-is-gone-fails-the-run.md)).
It needs the machine running, not the app: a Fakturace that answers 503 or stands behind its release
gate is backed up all the same.

- **A copy is `db/fakturace-nightly-<YYYY-MM-DD-HHMMSS>.db.gz` and is kept 35 days.** After its upload
  the run deletes the older ones, and only keys of exactly this shape. It asks the bucket for nothing
  else, so it cannot reach another backup, an image or a PDF.
- **A failed night is a failed run**, a deletion that failed included, since the copies hold customers.
  GitHub e-mails whoever last changed the schedule in the workflow's file.
- **No database is a green run with a warning only until the first copy exists**: Fakturace has not
  started on the machine yet. Once the bucket has a nightly copy, a missing database fails the run and
  no copy is deleted.
- **A database that was emptied is not noticed.** Fakturace started without its file makes a new one,
  and the run copies that. The way back is an older copy, so it has to be found out within 35 days.
- **GitHub switches a schedule off after 60 days without a commit in a public repository**, with an e-mail
  beforehand. **Actions → "Nightly backup of Fakturace"** says so and switches it on again.

### Backup guard drill

`deploy.yml`'s pre-migration backup step has no `continue-on-error`, so a failed
backup fails the `deploy` job and `flyctl deploy` never runs — a schema-changing
release can't ship without first backing up the old schema. The
[`.github/workflows/backup-guard-drill.yml`](../.github/workflows/backup-guard-drill.yml)
workflow proves that guard on demand: it runs the real `scripts/backup-database.sh`
against a nonexistent Fly app (so the backup fails organically — no production
contact), then asserts the deploy would be skipped.

Run it from **Actions → "Backup guard drill" → Run workflow**, or:

```shell
gh workflow run backup-guard-drill.yml --ref dev
```

A **green** run means the guard is healthy (backup failed → deploy stand-in skipped).
A red run means a backup failure would _not_ block a deploy — investigate before the
next migration release. This is the standing check for issue #228's "a simulated
backup failure fails the deploy job" criterion.

## Backing up the object stores (volume driver)

The pre-generated image variants and issue PDFs live as files under `/data/images`
and `/data/pdfs` on the volume. With the
[proxy from the setup step](#setup-do-this-once-per-session) running, stream a single
`tar` archive of both straight down over `ssh`:

```shell
ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
  root@localhost "tar -czf - -C /data images pdfs" \
  > cz-vednemesicnik-stores-$(date +%Y-%m-%d).tar.gz
```

Throughput is capped by the WireGuard tunnel (~150 KB/s), so a ~50 MB store takes a
few minutes — but it completes reliably.

> **Why not `rsync`?** `rsync` needs the binary on **both** ends, and the Fly
> container does not ship it — so the classic `rsync -e "ssh -p 10022" …` recipe can
> never work here. (Recent macOS also replaced `rsync` with `openrsync`, which rejects
> the remote-source syntax anyway.) Raw `ssh` + `tar` only relies on `ssh` and `tar`,
> both of which the container has.

Verify the archive is complete before trusting it — the important step, since a
truncated download otherwise looks fine:

```shell
gzip -t cz-vednemesicnik-stores-*.tar.gz && echo "OK"
tar -tzf cz-vednemesicnik-stores-*.tar.gz | wc -l   # file count sanity check
```

> **Bit-for-bit paranoia?** Build the archive on the volume, record its checksum, then
> compare after downloading:
>
> ```shell
> # on the server: build + print checksum
> fly ssh console --app cz-vednemesicnik \
>   -C "sh -c 'tar -czf /data/stores-backup.tar.gz -C /data images pdfs && sha256sum /data/stores-backup.tar.gz'"
>
> # download over the proxy
> ssh -p 10022 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
>   root@localhost "cat /data/stores-backup.tar.gz" > stores.tar.gz
>
> # compare locally, then clean up the server
> shasum -a 256 stores.tar.gz
> fly ssh console --app cz-vednemesicnik -C "rm -f /data/stores-backup.tar.gz"
> ```
