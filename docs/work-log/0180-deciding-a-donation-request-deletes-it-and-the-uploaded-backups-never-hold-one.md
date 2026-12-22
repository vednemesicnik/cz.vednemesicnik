# 0180. Deciding a donation request deletes it, and the uploaded backups never hold one

- Date: 2026-12-21
- Issues: #1587, #1584, #1058, #104

## Context

Donation confirmations are the second kind of request in Žádosti, the first one after 0175 gave each
kind its queue and its group. A donor writes a name, a date of birth or a company number, an address
and up to ten bank accounts into a public form. #1058 had decided that a person sends the
confirmation from `dary@` and that the request's data goes once it is sent.

The deletion had two holes. The bucket keeps an uploaded backup for two years, and an old one is
deleted only when a later backup runs, so a shorter retention would not hold either. SQLite leaves a
deleted row's bytes in its file and in the write-ahead log, and the volume's snapshots copy the file.

## Outcome

- **A donation request has one state, _Čeká_, and deciding it deletes it**: marked as sent, or ended
  with a reason. Nothing stays, neither a row of history nor a count.
- **The e-mail that ends a request goes before the deletion**, under a key of the request, since the
  deletion takes what the e-mail says. Mail that is not taken deletes nothing.
- **The uploaded backups leave donation requests out.** `scripts/backup-database.sh` deletes them,
  the kept outcomes and the limits' counters from its copy and vacuums it.
- **The live file keeps no deleted row**: the server kit's `isErasingDeleted` turns on SQLite's
  `secure_delete`, and after each such deletion and every hour the file is `VACUUM`ed and its
  write-ahead log emptied: `secure_delete` alone left copies of rows SQLite had moved between pages.
  The volume's daily snapshots, 5 days, are the only copy left, and the form tells the donor so.
- **The form opens with its group.** Every path under `/form/donation` answers 404 until the
  administrator sets the kind's group in Settings, so the kind has no `isUnreleased()` gate.
- **The notice e-mail names the year and carries a link, nothing of the donor**: it goes to a group,
  so every member's inbox would keep a copy the app cannot delete.
- **Both public forms run on one flow**, `apps/zadosti/app/actions/form/code-flow.server.tsx`, and
  share one count of the limits and the daily cap.
- **`requests` has a `scope`** in its one-waiting rule: empty for an account, the year and the donor
  for a donation, so one mailbox may ask for two years or for a person and their company.

## What follows

- After a restore from the bucket the waiting donation requests are missing, and the donors ask
  again. A restore from a snapshot has them.
- A new table that holds a donor's data goes with the request (`ON DELETE CASCADE`) or into both
  deletions, the app's and the backup script's.
- #1607 can look payments up by `donation_details.year` and the rows of `donation_accounts`. Marking
  as sent is the step #1606 would take over.
- A waiting request is never deleted by itself. A deadline is worth deciding if requests are left
  lying.
- The membership kind (#1593) reuses the public flow and brings its own states.
- The current state is in [apps/zadosti/docs/product.md](../../apps/zadosti/docs/product.md)
  § The donation confirmation and [apps/zadosti/docs/security.md](../../apps/zadosti/docs/security.md)
  § The donors' data.

## Turned down

- **Keeping a decided request for a while, or a row without the donor's data**: who asked and when is
  the donor's data again, and `dary@` holds the confirmation that went.
- **Keeping the backups for 90 days**: an old backup goes only when a later one runs, so the form
  could promise no number, and every other app's history would shrink with it.
- **A release gate**: it would take a release to open the form, and setting the group is a step
  somebody has to take anyway.
- **The donor's name in the notice**: it saves one click and leaves the data in inboxes for good.
- **Two pull requests, the form and then the queue**: the form alone would store data nobody may see.
