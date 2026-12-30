#!/bin/sh

# Backs up the production SQLite databases (the web's, Publikace's, Žádosti's, Schůzky's,
# Portál's, Úkoly's and Fakturace's) to the Tigris bucket under db/, or, with --nightly,
# Fakturace's alone under db/fakturace-nightly-….
# Runs the whole payload on the app machine (fast egress) over `fly ssh console`:
# sqlite3 .backup -> gzip -> integrity check -> upload -> verify -> prune. The S3
# parts use the in-image `object-store` CLI (apps/web/scripts/object-store-cli.ts over
# @aws-sdk, baked in as /usr/local/bin/object-store) — the image ships no `aws`
# binary. The machine already has $DATABASE_URL, $PUBLIKACE_DATABASE_PATH,
# $ZADOSTI_DATABASE_PATH, $SCHUZKY_DATABASE_PATH, $PORTAL_DATABASE_PATH, $UKOLY_DATABASE_PATH,
# $FAKTURACE_DATABASE_PATH, $BUCKET_NAME and the Tigris credentials in its environment.
#
# Usage: sh ./scripts/backup-database.sh [key-suffix | --nightly]   (pnpm db:backup)
#   key-suffix — optional, e.g. -pre-migration for the deploy-time backup.
#   --nightly  — Fakturace alone, whose accounting records need a way back older than the
#                volume's own snapshots; its copies are kept 35 days (log 0240).
# Env: FLY_APP (default cz-vednemesicnik), FLY_API_TOKEN (for CI; flyctl reads it).
#
# See docs/_manual-database-backup.md and the callers backup.yml, backup-nightly.yml and deploy.yml.

# Callers invoke this as `sh ./scripts/backup-database.sh`, which ignores shebang
# flags, so enable errexit here in the body rather than on the shebang.
set -e

NIGHTLY=''
if [ "${1:-}" = '--nightly' ]; then
  NIGHTLY=1
  shift
fi
SUFFIX="${1:-}"

# The suffix is spliced into a remotely executed command, so allow only an empty
# value or a strict kebab flag like -pre-migration.
case "$SUFFIX" in
  '' | -[a-z][a-z-]*) : ;;
  *) echo "Invalid key suffix '$SUFFIX' (expected empty or e.g. -pre-migration)." >&2; exit 1 ;;
esac
if [ -n "$NIGHTLY" ] && [ -n "$SUFFIX" ]; then
  echo "--nightly takes no key suffix." >&2
  exit 1
fi

FLY_APP="${FLY_APP:-cz-vednemesicnik}"

# The remote payload is SETUP and then one of ALL_APPS and FAKTURACE_ALONE. Everything in them runs
# on the machine: $DATABASE_URL, every <APP>_DATABASE_PATH, $STAMP and the object-store credentials
# expand THERE (kept literal inside single quotes below); only ${SUFFIX} is spliced in locally.
# Prints BACKUP_OK as the final line iff every backup + upload + verify succeeded — the caller
# greps for it so a failure (or a truncated stream) can never masquerade as success.
# The EXIT trap (0, dash-portable) removes the plaintext snapshots even on failure so
# no unencrypted DB copy is ever left on the machine.
SETUP='set -e
WEB=/tmp/backup-$$-web.db
PUBLIKACE=/tmp/backup-$$-publikace.db
ZADOSTI=/tmp/backup-$$-zadosti.db
SCHUZKY=/tmp/backup-$$-schuzky.db
PORTAL=/tmp/backup-$$-portal.db
UKOLY=/tmp/backup-$$-ukoly.db
FAKTURACE=/tmp/backup-$$-fakturace.db
trap "rm -f $WEB $WEB.gz $PUBLIKACE $PUBLIKACE.gz $ZADOSTI $ZADOSTI.gz $ZADOSTI-wal $ZADOSTI-shm $SCHUZKY $SCHUZKY.gz $PORTAL $PORTAL.gz $UKOLY $UKOLY.gz $FAKTURACE $FAKTURACE.gz" 0
STAMP=$(date +%F-%H%M%S)
backup() {
  sqlite3 "$1" ".backup $2"
  if [ -n "$4" ]; then sqlite3 -bail "$2" "$4"; fi
  gzip -f "$2"
  gzip -t "$2.gz"
  object-store put "$2.gz" "$3"
  object-store stat "$3" >/dev/null
  rm -f "$2.gz"
  echo "Uploaded $3"
}
'

# Seven databases share the volume: the web's under db/backup-…, Publikace's under
# db/publikace-backup-…, Žádosti's under db/zadosti-backup-…, Schůzky's under db/schuzky-backup-…,
# Portál's under db/portal-backup-…, Úkoly's under db/ukoly-backup-… and Fakturace's under
# db/fakturace-backup-…, one timestamp for all.
# A machine whose image predates an app has no <APP>_DATABASE_PATH, and an app that never started
# (its configuration refused) has no file yet; either skips that app with a line, so an app's
# problem never blocks the web's backup. Each app creates its file at the path this reads, so
# the two cannot point at different files.
# The key carries a full timestamp (not just the date) so a second migration deploy
# on the same day can't overwrite the morning's backup; the temp files are PID-scoped
# ($$) so a concurrent quarterly + deploy run can't upload each other's torn file.
# Žádosti's backup leaves the donation requests, the enrolments to the newsroom and the applications
# for membership out: a donation is deleted once decided, an enrolment 6 months later and an
# application by whoever filled it in or 30 days unsent, which a copy kept for 2 years would undo, so only the volume's own snapshots (5 days) ever hold them. They go from the temporary
# copy, never from the live file, with what else names the applicant (the outcomes a browser may
# still ask for, the addresses the limits count), and VACUUM drops what the deleted rows left in
# the pages. It keeps the rowids, as the test checks.
# The kinds are spelled by their characters, "donation", "enrolment" and "membership", because the payload
# travels inside single quotes and so cannot hold a quoted SQL string.
ALL_APPS='WITHOUT_APPLICANTS="PRAGMA foreign_keys = ON;
DELETE FROM requests WHERE kind IN (char(100, 111, 110, 97, 116, 105, 111, 110),
  char(101, 110, 114, 111, 108, 109, 101, 110, 116),
  char(109, 101, 109, 98, 101, 114, 115, 104, 105, 112));
DELETE FROM request_outcomes;
DELETE FROM limit_events;
VACUUM;"
backup_app() {
  if [ -z "$1" ]; then
    echo "No ${2}_DATABASE_PATH on this machine; $2 skipped."
  elif [ ! -f "$1" ]; then
    echo "WARNING: $1 does not exist ($2 never started); $2 skipped."
  else
    backup "$1" "$3" "$4" "$5"
  fi
}
backup "$DATABASE_URL" "$WEB" "db/backup-$STAMP'"$SUFFIX"'.db.gz"
backup_app "$PUBLIKACE_DATABASE_PATH" PUBLIKACE "$PUBLIKACE" "db/publikace-backup-$STAMP'"$SUFFIX"'.db.gz"
backup_app "$ZADOSTI_DATABASE_PATH" ZADOSTI "$ZADOSTI" "db/zadosti-backup-$STAMP'"$SUFFIX"'.db.gz" "$WITHOUT_APPLICANTS"
backup_app "$SCHUZKY_DATABASE_PATH" SCHUZKY "$SCHUZKY" "db/schuzky-backup-$STAMP'"$SUFFIX"'.db.gz"
backup_app "$PORTAL_DATABASE_PATH" PORTAL "$PORTAL" "db/portal-backup-$STAMP'"$SUFFIX"'.db.gz"
backup_app "$UKOLY_DATABASE_PATH" UKOLY "$UKOLY" "db/ukoly-backup-$STAMP'"$SUFFIX"'.db.gz"
backup_app "$FAKTURACE_DATABASE_PATH" FAKTURACE "$FAKTURACE" "db/fakturace-backup-$STAMP'"$SUFFIX"'.db.gz"
# Retention: drop db/ backups older than 2 years. Best-effort — never fails the
# job, the backups above already succeeded. ISO date -> YYYYMMDD integer compare;
# the date starts right after each prefix (10, 20, 18, 15, 18, 17, 16 and 20 characters).
# The nightly copies of Fakturace match none of these patterns, so they are left to their own run.
CUTOFF=$(date -d "-2 years" +%Y%m%d)
object-store ls db/ | while read -r _ NAME; do
  case "$NAME" in
    db/backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c11-20 | tr -d -) ;;
    db/publikace-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c21-30 | tr -d -) ;;
    db/zadosti-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c19-28 | tr -d -) ;;
    # Backups of Účty, from before it was renamed Žádosti (#1585), until they age out.
    db/ucty-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c16-25 | tr -d -) ;;
    db/schuzky-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c19-28 | tr -d -) ;;
    db/portal-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c18-27 | tr -d -) ;;
    db/ukoly-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c17-26 | tr -d -) ;;
    db/fakturace-backup-*.db.gz) D=$(printf "%s" "$NAME" | cut -c21-30 | tr -d -) ;;
    *) continue ;;
  esac
  case "$D" in
    [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9])
      [ "$D" -lt "$CUTOFF" ] && object-store rm "$NAME" || true ;;
  esac
done || true
echo BACKUP_OK'

# Fakturace's nightly run. A machine without its database is no failure only until the first
# nightly copy: before it the app has never started, after it the database is gone, and a run
# that skipped it in silence would let the copies be all there is.
# The listing asks for this run's own prefix alone and only a key of the exact shape is deleted, so
# nothing else in the bucket is within reach. The deletion comes after the upload, and unlike above
# its failure fails the run: the copies hold customers, and 35 days is what we say about them.
FAKTURACE_ALONE='COPIES=$(object-store ls db/fakturace-nightly-)
if [ ! -f "$FAKTURACE_DATABASE_PATH" ]; then
  if [ -n "$COPIES" ]; then
    echo "The database of Fakturace is missing (${FAKTURACE_DATABASE_PATH:-no FAKTURACE_DATABASE_PATH}), though the bucket has nightly copies of it. No copy was deleted."
    exit 1
  fi
  echo "WARNING: Fakturace has never started on this machine; there is nothing to back up yet."
  echo BACKUP_OK
  exit 0
fi
backup "$FAKTURACE_DATABASE_PATH" "$FAKTURACE" "db/fakturace-nightly-$STAMP.db.gz"
CUTOFF=$(date -d "-35 days" +%Y%m%d)
echo "$COPIES" | while read -r _ NAME; do
  case "$NAME" in
    db/fakturace-nightly-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9].db.gz)
      D=$(printf "%s" "$NAME" | cut -c22-31 | tr -d -)
      if [ "$D" -lt "$CUTOFF" ]; then object-store rm "$NAME"; fi ;;
  esac
done
echo BACKUP_OK'

if [ -n "$NIGHTLY" ]; then
  REMOTE_SCRIPT="$SETUP$FAKTURACE_ALONE"
  echo "Backing up Fakturace's database on $FLY_APP to the bucket under db/fakturace-nightly-…"
else
  REMOTE_SCRIPT="$SETUP$ALL_APPS"
  echo "Backing up the databases of $FLY_APP to the bucket under db/ (suffix: '${SUFFIX:-none}')…"
fi

# Capture so we can both surface the machine output and assert the success marker.
# Disable errexit only around the flyctl call so we always reach the marker check
# and can print the machine output even when flyctl exits non-zero.
set +e
OUTPUT=$(flyctl ssh console --app "$FLY_APP" -C "sh -c '$REMOTE_SCRIPT'" 2>&1)
STATUS=$?
set -e
printf '%s\n' "$OUTPUT"

case "$OUTPUT" in
  *"nothing to back up yet"*BACKUP_OK*) echo "✅ Nothing to back up yet." ;;
  *BACKUP_OK*) echo "✅ Backup uploaded and verified." ;;
  *) echo "❌ Backup did not complete (no success marker; flyctl exit $STATUS)." >&2; exit 1 ;;
esac
