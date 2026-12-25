# 0208. A signed declaration is a file beside the database, and a draft of an application waits on the server

- Date: 2026-12-25
- Issues: #1593, #1801

## Context

An application for membership moves from the web to Žádosti (epic #1584). It is the first request that a
code does not send: the applicant prints a declaration, signs it and uploads a scan, often on another day.
And it is the first file with personal data that a Remix app keeps: a name, a date of birth, an address and
a signature on one sheet, up to 8 MB.

The web held the unfinished application in a cookie and handed the scan straight to an Apps Script, which
filed it on Drive. The apps' databases are rewritten whole every hour (`eraseDeletedRows`), so that a deleted
row leaves no trace, and they share one volume of 1 GB.

## Outcome

- **The declaration is a file in a folder beside the database**, named by its row's id. The row holds its type
  and size. The name it came with is kept nowhere.
- **All the declarations together take at most 200 MB.** Over it an upload is refused and reported, because a
  full volume would stop every app.
- **The file is written before the transaction** and removed when that fails; an hourly sweep deletes a file no
  row names. An application can therefore never be waiting without its declaration.
- **The draft is an unverified request**, with the instant its address was proved in
  `membership_details.address_verified_at`. `verified_at` is written only with the declaration, so queues, counts,
  Portál and the rule of one waiting request needed no change. It is kept 30 days, and the applicant can delete it.
- **The uploaded backups carry neither the applications nor the files.** The form promises a deletion, which a
  copy kept two years would undo.
- **The kind is behind the release gate until #1803**, which ships with #1594: an application nobody can admit
  would be lost to the applicant.

## What follows

- A volume lost before a declaration is filed on Drive (#1594) loses it, but for the daily snapshots, and the
  applicant has to send it again.
- A deleted file is not overwritten on the disk, unlike a deleted row. It is an accepted risk
  ([Žádosti's security document](../../apps/zadosti/docs/security.md#accepted-risks)).
- Whoever serves the file asks the access rule on every request (#1802).
- A second app that keeps files is the reason to move `scan-files.server.ts` into the server kit.
- 200 MB is at least 25 declarations of the largest size. A year with more waiting ones is a reason to raise it,
  with the volume.

## Turned down

- **The file in SQLite**: the hourly rewrite would copy every declaration and hold up the apps of the process.
- **The bucket the backups go to**: one more place a signed document has to be deleted from, for files that
  #1594 moves to Drive anyway.
- **The draft in a cookie, as on the web**: the details would travel with every request, and nothing could
  delete them after 30 days.
- **Opening the form before #1594**: two places would decide applications, or none.
