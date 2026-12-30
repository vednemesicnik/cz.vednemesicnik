# Manual database restore

> **Important:** the database references image files by `id` + `version` and issue
> PDFs by `id`. Both image binaries and issue PDFs live outside the DB, in the object
> store. Restoring the database together with the object stores keeps both in sync.
> - **Volume driver (`STORE_DRIVER=volume`):** restore the object stores (images and
>   PDFs) from the matching backup date together with the database, so the stored
>   files line up with the rows referencing them (see
>   [Restoring the object stores](#restoring-the-object-stores-volume-driver)).
> - **Tigris driver (`STORE_DRIVER=tigris`):** the images and PDFs live durably in
>   the bucket and are not restored from a DB backup. Just make sure the restored
>   database's `id`/`version` values match the objects still present in the bucket
>   (they do, unless the bucket was independently pruned).

## How to manually restore the database
1. SSH into the sftp shell.
```shell
fly ssh sftp shell --app cz-vednemesicnik
```
2. Upload the backup file to the app directory.
```shell
put /path/to/cz-vednemesicnik-backup-YYYY-MM-DD.db.gz /srv/backup.db.gz
```
3. Exit the sftp shell by pressing `Ctrl`+`D`.
4. SSH into the console.
```shell
fly ssh console --app cz-vednemesicnik
```
5. Unzip the backup file.
```shell
gunzip /srv/backup.db.gz
```
6. Restore the database file by copying it with the `.restore` command.
```shell
sqlite3 $DATABASE_URL ".restore /srv/backup.db"
```
   For Publikace, restore into its own file instead, from a `db/publikace-backup-…` key, and
   restart the machine after the console (step 9). Drive is not restored with it. Folders and
   Docs made after the backup stay on Drive unknown to the database, and the record queue
   rewrites the Registr and each Evidence from the restored rows. Somebody added to the newsroom's
   roster after the backup is missing from it; the web keeps their author and reports the gap. Add
   the person again under the same name and the web's next sync ties the author to them.
```shell
sqlite3 "$PUBLIKACE_DATABASE_PATH" ".restore /srv/backup.db"
```
   For Žádosti, the same from a `db/zadosti-backup-…` key into its own file, and a restart after
   the console too; a backup from before the rename (#1585) is a `db/ucty-backup-…` key. An e-mail sent after the
   backup stays sent. The folder `zadosti-scans` beside the database holds the signed declarations
   of the applications for membership, and an hourly job deletes every file there that the database
   does not know. The backup knows none, so **move the folder aside before
   the `.restore`**, as the first command below does when there is one. Put it back when the database comes from a
   snapshot after all, and delete it when it does not, since it holds people's data. The backup holds no donation request, no
   enrolment to the newsroom and no application for membership
   ([why](_manual-database-backup.md#automated-backups)): those waiting when the database was lost
   come back only from a Fly snapshot no older than 5 days. A snapshot can also bring back a
   request decided since, so go through the donations' queue after restoring one and end again
   what was already sent.
```shell
mv /data/zadosti-scans /data/zadosti-scans-kept
sqlite3 "$ZADOSTI_DATABASE_PATH" ".restore /srv/backup.db"
```
   For Schůzky, the same from a `db/schuzky-backup-…` key into its own file, and a restart
   after the console too. Events written into the association's calendar and e-mails sent
   after the backup stay as they are.
```shell
sqlite3 "$SCHUZKY_DATABASE_PATH" ".restore /srv/backup.db"
```
   For Portál, the same from a `db/portal-backup-…` key into its own file, and a restart after
   the console too. A source's last answers come back as they were, and each is asked again
   once it is older than its freshness.
```shell
sqlite3 "$PORTAL_DATABASE_PATH" ".restore /srv/backup.db"
```
   For Fakturace, follow [its own steps](#restoring-fakturace) instead: an older database would give the
   numbers of issued invoices out again.

   For Úkoly, the same from a `db/ukoly-backup-…` key into its own file, and a restart after the
   console too. A task an administrator deleted after the backup is back and has to be deleted again;
   whatever is past its three years goes by itself, at the nightly deletion.
```shell
sqlite3 "$UKOLY_DATABASE_PATH" ".restore /srv/backup.db"
```
7. Delete the unzipped backup file from the app directory.
```shell
rm /srv/backup.db
```
8. Exit the console by pressing `Ctrl`+`D`.
9. For Publikace, Žádosti, Schůzky, Portál, Úkoly or Fakturace, restart the machine from your own computer. Each
   migrates only at its start, so a `-pre-migration` backup keeps its old schema until then. In a
   [rollback](_deploy-to-fly.md#rolling-back), deploy the previous image instead: a restart of the
   newer one would apply its migrations again.
```shell
fly machine restart --app cz-vednemesicnik
```

## Trying a nightly copy of Fakturace

Everything stays on the machine, so no customer leaves it, and nothing touches the live database.

1. In the console (`fly ssh console --app cz-vednemesicnik`), list the copies and take the newest key:
```shell
object-store ls db/fakturace-nightly-
```
2. Download it beside nothing else and unpack it. `object-store get` refuses a file that is there, and
   the one it writes can be read only by its owner.
```shell
object-store get db/fakturace-nightly-<YYYY-MM-DD-HHMMSS>.db.gz /tmp/fakturace-trial.db.gz
gunzip /tmp/fakturace-trial.db.gz
```
3. Open it. The first line has to be `ok`, the second is the number of invoices and the third the number
   of rows of settings, always 1. Before the go-live there are no invoices, so the second is 0.
```shell
sqlite3 /tmp/fakturace-trial.db "PRAGMA integrity_check; SELECT count(*) FROM invoices; SELECT count(*) FROM settings;"
```
4. Delete it.
```shell
rm -f /tmp/fakturace-trial.db*
```

## Restoring Fakturace

An older database does not know the invoices issued after it was copied. Left alone, it would give
**their numbers to other invoices**, issue what the standing orders issued since a second time, and
rewrite the accountant's spreadsheet without all of it. **The jobs do this within a minute**, since the
older database says they are overdue. So the spreadsheet is copied first, and one command restores the
database, raises the numbers and pauses the standing orders.

1. **Take the newest copy there is**: a nightly one, at most a day old, or a daily snapshot of the volume
   when that is newer.
2. **Make a copy of the accountant's spreadsheet** in Google Drive (_File → Make a copy_). It is the list
   of what was issued after the copy of the database. When Fakturace has already run on an emptied
   database, the spreadsheet is emptied too: take an older version of it (_File → Version history_).
3. **Find the highest number in use in each series**, invoices (`20260014`) and corrective documents
   (`ODD20260003`), in that spreadsheet and among the PDFs on Drive. What counts is what follows the
   year: 14 and 3 here, and 15 in `2026015`, as the imported invoices are written. When the copy is from
   before New Year, find them for both years.
4. In the console, get the copy and keep the database as it is now, when it still opens:
```shell
object-store get db/fakturace-nightly-<YYYY-MM-DD-HHMMSS>.db.gz /tmp/fakturace.db.gz
gunzip /tmp/fakturace.db.gz
sqlite3 "$FAKTURACE_DATABASE_PATH" ".backup /data/fakturace.before-restore.sqlite"
```
5. **Restore, raise the numbers and pause the standing orders in one command**, with a pair of brackets
   for each series and year of step 3, one with no document left out. A number already higher in the copy
   stays. Keep what it prints: the numbers, and the customer and name of every standing order it paused.
```shell
sqlite3 -bail "$FAKTURACE_DATABASE_PATH" ".restore /tmp/fakturace.db" \
  "INSERT INTO number_ledger (series, year, sequence) VALUES ('invoice', 2026, 14), ('correction', 2026, 3) ON CONFLICT (series, year) DO UPDATE SET sequence = max(sequence, excluded.sequence);" \
  "UPDATE recurrence_plans SET paused_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), paused_by = 'obnovou' WHERE ended_at IS NULL AND paused_at IS NULL;" \
  "SELECT * FROM number_ledger;" \
  "SELECT customers.name, recurrence_plans.name FROM recurrence_plans JOIN customers ON customers.id = recurrence_plans.customer_id WHERE paused_by = 'obnovou' ORDER BY 1, 2;"
rm -f /tmp/fakturace.db*
```
6. **Restart the machine** from your own computer, which applies the migrations the copy does not have:
```shell
fly machine restart --app cz-vednemesicnik
```
7. **Go through what the copy does not know.** The invoices issued after it have their PDFs on Drive and
   their rows in the copied spreadsheet, and Fakturace cannot enter one under a given number, so agree
   with the accountant how they are kept. Payments, deliveries and changes to customers and their
   standing orders made since are entered again, before step 8, and a customer deleted since is deleted
   again.
8. **Switch the standing orders on again**, one by one at their customers, but only those step 5
   printed: somebody paused the others on purpose. One switched on goes on from its next date and issues
   nothing for the days before, so an invoice due since the copy that is not among those of step 7 is
   written by hand. When its date is today and that invoice is among them, switch the plan on tomorrow,
   and enter one missing from the copy tomorrow too. A plan that ends after a number of invoices counts
   neither those of step 7 nor those written by hand: lower its number by them first, and when none is
   left, end the plan or delete it instead.
9. When the books are right, delete `/data/fakturace.before-restore.sqlite`, which holds every customer.

## Restoring the object stores (volume driver)

Restore the image and PDF files from the archive created during backup. This replaces
the current contents of `/data/images` and `/data/pdfs`. (Not needed on the Tigris
driver — the bucket is the durable copy.)

1. SSH into the sftp shell.
```shell
fly ssh sftp shell --app cz-vednemesicnik
```
2. Upload the object-store archive to the app directory.
```shell
put /path/to/cz-vednemesicnik-stores-YYYY-MM-DD.tar.gz /srv/stores-backup.tar.gz
```
3. Exit the sftp shell by pressing `Ctrl`+`D`.
4. SSH into the console.
```shell
fly ssh console --app cz-vednemesicnik
```
5. Replace the current object stores with the archive contents (the archive holds
   both the `images` and `pdfs` directories).
```shell
rm -rf /data/images /data/pdfs
tar -xzf /srv/stores-backup.tar.gz -C /data
```
6. Delete the uploaded archive from the app directory.
```shell
rm /srv/stores-backup.tar.gz
```
7. Exit the console by pressing `Ctrl`+`D`.