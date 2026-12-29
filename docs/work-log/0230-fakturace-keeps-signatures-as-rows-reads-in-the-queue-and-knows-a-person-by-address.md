# 0230. Fakturace keeps signatures as rows, reads in the queue and knows a person by address

- Date: 2026-12-29
- Issues: #1951, #1603, #1602

## Context

Fakturace came with a synchronous store on `node:sqlite`, a second one in memory, 23 migrations with a
runner of their own, and signature images in a folder beside the database
([0229](0229-fakturace-joins-the-repository-as-a-cleaned-working-tree-without-its-history.md)). Moving
it onto the server kit's database left three things to settle:

- Žádosti keeps its scans as files beside its database
  ([0208](0208-a-signed-declaration-is-a-file-beside-the-database-and-a-draft-waits-on-the-server.md)),
  and Fakturace had files too.
- The kit queues writes, and the other apps read outside the queue. A transaction shows its unfinished
  rows to everybody on its connection, and an invoice is put together from several queries.
- The app matched a person by Google's identifier of the account, the other apps by the address.

## Outcome

**A signature is a row.** `signatures` holds each image once, under the sha256 of its bytes. An issued
document refers to it by a foreign key, so an image in use cannot be deleted.

**Every method of the store is one turn in the queue, a read included**
(`apps/fakturace/app/data/turn.server.ts`). A write is a transaction as well, and a number is given out
in the transaction that stores its document.

**A person is their e-mail address.** `people` has one row per address, in lower case, as in Úkoly.

## What follows

- One backup file carries the whole state of Fakturace.
- **An address handed on to a colleague hands on the whole row**: the signature until they replace it,
  under their own name, and the appointment to sign for the association, so the standing orders print
  the new name over the old signature. The former holder's open sign-ins stay open while they are
  used, until the new holder ends them in _Váš účet_; from #1952 on they end seven days after the
  sign-in, as in the other apps. The new holder uploads their signature before the next standing order
  runs.
- An address that changes starts a new person, who uploads theirs again and is chosen again as the one
  who signs for the association. An invoice already issued does not change with either.
- Nothing deletes a person. Úkoly sweeps the ones nothing names; here it comes with the jobs (#1952).
- Should Fakturace take on the hourly rewrite of its database (`eraseDeletedRows`), the images are
  copied with it, which a few of this size bear.
- Nothing sweeps an image no document refers to. It is worth doing only if there are ever many.
- Reads stand in a queue behind writes. With a handful of people it is not seen; a slow report would
  be a reason for a second connection to read on, never for reading beside a write.

## Turned down

- **Images as files, as Žádosti's scans.** There is about one for each person who issues, of 500 kB at most.
  Žádosti's take up to 8 MB each in a database rewritten whole every hour. A restore of the database without its folder would print invoices with a blank
  space where the signature was.
- **Queueing the writes alone, as the other apps.** Their screens read a row or a list; here half an
  invoice would be an accounting document without its lines.
- **Keeping Google's identifier.** The shared sign-in does not hand it over, and Fakturace alone would
  match people in another way than every other app.
- **Keeping the store in memory for the tests.** Two stores have to be kept alike, and SQLite in memory
  is quick enough for the whole suite.
