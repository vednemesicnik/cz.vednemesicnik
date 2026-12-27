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
9. For Publikace, Žádosti, Schůzky, Portál or Úkoly, restart the machine from your own computer. Each
   migrates only at its start, so a `-pre-migration` backup keeps its old schema until then. In a
   [rollback](_deploy-to-fly.md#rolling-back), deploy the previous image instead: a restart of the
   newer one would apply its migrations again.
```shell
fly machine restart --app cz-vednemesicnik
```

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