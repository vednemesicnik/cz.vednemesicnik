# How Fakturace is built

What it does is in [product.md](product.md), and whom it lets in, and what it protects, in
[security.md](security.md). This document says how it stands today, before all of it is on what the
other Remix apps share; § What is still its own names each part and the issue that moves it.

## The stack and where it runs

Remix 3 on Node 26, with `node:sqlite` and `Temporal` and no other database or date library.
`createFakturace(environment, { reportError })` in `app/fakturace.server.ts` puts it together and
returns `{ fetch, close }`, the contract every Remix app has with the repository's host. The host
serves it on `fakturace.vednemesicnik.cz` and, outside production, `fakturace.localhost`, with its
variables prefixed `FAKTURACE_` and its database at `/data/fakturace.sqlite`
([\_deploy-to-fly.md § Fakturace](../../../docs/_deploy-to-fly.md#fakturace)); `server.ts` starts it on
its own, on port 44600.

**The configuration is the record it is handed**, and nothing under `app/` reads `process.env`
(`app/environment.server.ts`). In production a missing variable refuses the start, by name, before
anything is opened. Elsewhere a service without its address answers that it is unavailable.

**The release gate** (the server kit's `releaseGate()`) wraps the whole of it: until
`fakturace-v1.0.0` every path answers a bare 404 in production, and no background work starts, so a
standing order cannot issue an invoice here while the old script still issues them
([log 0238](../../../docs/work-log/0238-fakturaces-release-gate-holds-its-background-work-too-and-an-unchecked-group-lets-nobody-in.md)).

`app/router.ts` builds the router over `app/routes.ts`, with its middleware in the order its
comment explains. Every address is English. Pages are drawn on the server; islands are hydrated from
`**/public/**`, compiled for the browsers in `.browserslistrc`.

**The browser runs the shared entry**, `packages/ui/public/entry.ts`, as in every other Remix app
([log 0217](../../../docs/work-log/0217-the-remix-apps-share-one-browser-entry-and-a-first-versions-gate-stands-outside-the-error-pages.md)):
the wait of a page change, the sentence when one fails and the toasts are its own. The one thing
Fakturace needs before the page is left, _Neuložené změny_ of an issued invoice, is asked by the
form's own island, whose `navigate` listener runs in the capture phase, before the entry's
(`app/actions/invoices/public/pending-changes-island.tsx`).

**A question about an invoice or a customer has an address of its own**: `GET` draws it in a dialog
over the page it was asked on, and `POST` on the same address answers it. About a customer it stands
over _Údaje_. About an invoice it stands over the invoice, its preview, the form, the list or the
customer, and the address says which: `from` with the list's year, filter, search and page
(`app/ui/asked-from.ts`). A page the app does not know there is taken for the invoice's own. The
answer leads back to it. A refused field comes back in the dialog with the 422; a question the
invoice's state no longer offers leads back without asking, and an answer that comes too late says why
in a toast
([log 0248](../../../docs/work-log/0248-a-question-in-fakturace-has-an-address-of-its-own-and-its-forms-guard-themselves-over-the-shared-entry.md)).
The dialogs are in `app/actions/invoices/questions/`, each act in a file of its own beside them. Each
drawing of a question carries a key, so an answer sent twice is written once.

**Issuing with _Stáhnout PDF_ hands the file over on the page it leads to**, once: the session keeps
the address and the page asks the browser for it (`app/middleware/waiting-download.server.ts`). **A
download that fails** leads to the invoice's detail, which says so in a banner with _Zkusit znovu_
and _Zavřít_ (`app/middleware/failed-download.server.ts`).

## The layers

- **`app/domain/`** holds the rules: the invoice's states, money as whole hellers, the numbering, the
  standing orders, the payment descriptor behind the QR code. It imports no store.
- **`app/data/`** holds the store, a module for each thing it keeps: customers, invoices, deliveries,
  payments, filed documents, standing orders, issuing parties, settings and people.
  `invoice-repository.server.ts` joins them into the `InvoiceRepository` the controllers take. The
  signatures (`signatures.server.ts`) are apart, and the sessions are the server kit's store. What
  an act does to an invoice is in `invoice-transitions.ts`, which touches no table.
- **`app/actions/`** holds a controller and its pages for each route group; **`app/ui/`** the
  components they share.
- **`app/gas/`**, **`app/google/`** and **`app/registry/`** are what the app calls outside.

## Data

One SQLite file (`DATABASE_PATH`, `./db/fakturace.sqlite` by default) holds all of the app's state,
the images of signatures included ([signature.md](signature.md)). It keeps the conventions of every
Remix app here ([migrations.md](../../../packages/server-kit/docs/migrations.md)): CUID row ids,
`STRICT` tables, times in UTC, days as `2026-12-29`, and row types generated from the migrations. The
server migrates it, gives an empty one its first data and drops the sessions that are over, and only
then listens.

| Table                                  | What it holds                                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `customers`                            | the saved customers                                                                            |
| `invoices`, `invoice_items`            | both kinds of document, told apart by `series`, with the customer's copy                       |
| `issuing_parties`                      | our details as printed, addressed by their own hash; rows are only added                       |
| `payments`                             | money that arrived                                                                             |
| `invoice_events`                       | the history; rows are only added                                                               |
| `document_versions`                    | each filed PDF: its Drive file, its hash and the invoice as it stood                           |
| `recurrence_plans`, `recurrence_items` | the standing orders                                                                            |
| `number_ledger`                        | the highest number given out, by series and year; it never goes down                           |
| `people`                               | who has signed in, by e-mail address, with their signature and the issuer's word               |
| `signatures`                           | the images of signatures, addressed by their own hash; unused ones are deleted                 |
| `settings`                             | one row: our details, the texts of the e-mails, who signs for the association                  |
| `administrators`                       | who may change Nastavení, by e-mail address, and who added them                                |
| `access_groups`                        | the Google groups whose members get in, with the name the service gave them                    |
| `settings_changes`                     | every changed field of Nastavení, who and when, in the server kit's shape; rows are only added |
| `app_account`                          | the one Google account the app works as, with its encrypted refresh token                      |
| `sessions`                             | the server side of the session cookie                                                          |
| `job_runs`, `job_starts`               | the runs of the background jobs and who started one, in the server kit's shape                 |

**Who did something is the ID of their row in `people`**, an `Author` of `app/domain/person.ts`, and a name
alone only where there is no person: the scheduler, the old spreadsheet, a row older than the link. A
`CHECK` keeps a row from holding both. The names are read when a page is drawn, with the server kit's
`readPersonNames()`
([log 0246](../../../docs/work-log/0246-every-apps-settings-keep-one-record-of-changes-and-a-person-goes-by-the-name-they-have-now.md)).

The lines of an invoice and of a standing order have no id: their key is the parent and the position,
every save writes them anew, and nothing refers to a line.

**Every method of the store is one turn in the queue of the connection**, a read as well as a write
(`app/data/turn.server.ts`). A transaction shows its unfinished rows to everybody on its connection,
and an invoice is put together from several queries, so one read beside a write could come out without
its lines ([log 0230](../../../docs/work-log/0230-fakturace-keeps-signatures-as-rows-reads-in-the-queue-and-knows-a-person-by-address.md)).
A function under a method takes the handle it is given and never asks for a turn, since a turn inside
another waits for itself.

**A number is given out in the transaction that stores its document.** An issue that fails gives its
number back with the rest, so the series has no gap, and two at once stand in the queue and get two
numbers in a row.

What happened is an instant, `Temporal.Instant` in the code and UTC text in the database, and it becomes
Prague's time only where a person reads it. A date of an invoice is a day without a time.

An act that must not happen twice carries a key (`act_key`): the same press sent again finds its
first result instead of writing a second payment.

## The import of the old invoices

`scripts/import-invoices.ts` takes the invoices issued before Fakturace out of the spreadsheet behind
`SCRIPT__Billing__Invoices`. It reads the lists _Faktury_, _Položky_, _Odběratelé_ and _Nastavení_,
each exported as CSV into one folder outside the repository, since they hold real customers.

```sh
pnpm import:invoices --from <folder> --issuer "<account>=<name>"          # tries it, writes nothing
pnpm import:invoices --from <folder> --issuer "<account>=<name>" --write
```

The script reads `DATABASE_PATH`, `GAS_INVOICE_PDF_URL` and `GAS_INVOICE_PDF_SECRET`, first with the
prefix `FAKTURACE_`. Without a database a trial runs on an empty one in memory, and without the
service of the PDFs it leaves them unchecked and says so; `--write` refuses to run without either.
On the server the command is `node scripts/import-invoices.ts` in `/srv/apps/fakturace`, with the same
arguments. `--issuer` gives a name to an account of the column _Vystavil_ that has never signed in here, once
for each, and `"=<name>"` to the rows where the column is empty.

**All or nothing.** The script lists every problem at once, by the list, the row and the column and
never by what a cell holds, and one is enough for nothing to be written. Before it commits, it reads
the invoices back and compares their counts and totals by year and state with the spreadsheet's.

**It only adds.** An invoice whose number is here already, and a customer whose name or IČO is, stay
as they are, so a second run is safe. Only a customer without an IČO who has been renamed here since
would come twice. Where one IČO has more customers, such as two branches of a school, and Fakturace
knows it under another name, none is added and their invoices stay under nobody: the script names the
rows. Add such customers by hand under the names the spreadsheet has, after the trial and before
`--write`, since invoices already imported are not linked later. A difference that came after the first import shows in the totals.

**The amounts are read as the cells show them.** Before the export the columns with amounts get two
decimal places, or a price of 100,50 comes out as 101; the script gives a notice when a whole column
has no hellers. Both totals in the report come from the same files, so compare them with a sum made in
the spreadsheet itself.

**An imported invoice is one that has gone out.** It is _Odeslaná_, _Zaplacená_ or _Stornovaná_, with
no day or way of sending, since the spreadsheet holds neither. A payment is written as a bank transfer. Our own
details come from _Nastavení_ and are therefore today's; what the customer received is the PDF on
Drive, which the script reads once for its hash and neither renders nor changes.

**The way back** is the copy of the database the script makes beside it before it writes
(`fakturace.before-import-<time>.sqlite`), and prints. Stop the app, put the copy in the database's place
without its `-wal` and `-shm`, and start the app again. It is a way back only until somebody works in
the app: what they do after the import is not in the copy.

**The copy and the exported files hold every customer.** Delete both once the totals are confirmed. The
report itself names no customer, but a line of a failed read has the address of the service of the
PDFs, so leave that one out of a message.

## Sign-in

Google says who a person is, the list of administrators whether they may change Nastavení, and
membership in the groups of `access_groups` whether they may work with invoices. The server kit does the
first (`createGoogleSignInController`, the silent sign-in included), keeps both lists
(`createAdministratorStore`, `createListedGroupStore`) and the answers about membership
(`createGroupAnswers`); `app/auth/access.server.ts` holds the rule,
and [security.md § Who gets in](security.md#who-gets-in) what follows from it. The rule is asked at the
sign-in and again on every request (`app/middleware/auth.server.ts`), and `requireMember()` and
`requireAdministrator()` guard the routes by its answer. A sign-in lasts 7 days from its
start.

The name an invoice is issued under is the one the membership service sends, or Google's when it sends
none. While the service does not answer, a name already stored stays.

A person is known by their e-mail address alone, as in the other apps. An address handed on to a
colleague hands on the row with its signature, and an address that changes starts a new one.
A person nothing names and who set nothing is deleted at night, with the images nobody signs with any
more (_Úklid přihlášení_ below).

## The app's Google account

The app calls Google's APIs as one account of its own, `fakturace.app@`, connected by an administrator in
Nastavení and stored in `app_account`. It is the server kit's whole (`createConnectedAccount()`), with
the card, the banner over an administrator's pages and the consent, as in Žádosti and Schůzky. The app
adds its scope and its words (`app/domain/app-account.ts`), its table and who may connect it. A
connection is a row of `settings_changes`; Google ending it is not, since nobody did it.

**It writes the accountant's sheet and nothing else** (`app/google/accounting-sheet.server.ts`), a tab for
each year that has a document:

- **One call reads what the tabs say, one call writes every year that differs.** Google carries a
  `batchUpdate` out whole or not at all, so a failed write leaves the sheet as it was. A lost answer
  mends itself: the next run finds the new fingerprint, or writes the same again.
- **A year is known by a fingerprint** of its header, rows and their formats, kept in the tab's
  metadata, where nobody reading the sheet can sort or delete it.
- **A tab is written over whole**, and what stood below or beside the rows is cleared. The widths of
  the columns and a person's own tabs stay.
- **Dates and amounts are values to sort and sum, everything else a text**: a name that starts with `=`
  is no formula, and an IČO keeps its leading zero.

Without the account the job _Tabulka pro účetní_ fails and says so; everything else works
([log 0247](../../../docs/work-log/0247-fakturace-writes-the-accountants-sheet-as-its-own-account-and-starts-without-it.md)).

## Work in the background

The jobs run in the app's own process through the server kit's `createJobRunner()`, at Prague's times,
and `job_runs` records every run. They start with `createFakturace()`, outside production until the
release gate comes off, and its `close()` waits up to three seconds for a run in progress. Which jobs
there are and what people read of them is `app/jobs/jobs.ts`; what each does, `app/jobs/job-work.server.ts`.

| Job                | When                                 | What it does                                                              |
| ------------------ | ------------------------------------ | ------------------------------------------------------------------------- |
| Opakované faktury  | every hour, again 10 min after dying | issues the invoices that are due and files the documents that are missing |
| Nedoručené e‑maily | every 15 minutes                     | reads three days of failed deliveries and marks the invoices              |
| Tabulka pro účetní | every hour                           | rewrites each year of the accountant's sheet that no longer matches       |
| Úklid přihlášení   | daily at 3:00                        | deletes expired sessions, people nothing names and signatures nobody uses |

Each decides from what is stored and not from when it last ran, so running twice does nothing twice.
A service that did not answer is a failed run, never a quiet one, and so is one that is not set up:
_Nedoručené e‑maily_ without its script and _Tabulka pro účetní_ without its sheet or account fail by the
name of what is missing, and the app runs.

A job that failed twice in a row or stopped reporting is told over every administrator's page
(`loadFailingJobs()` of the kit, `app/jobs/watched-jobs.server.ts`); while the app's account is not
connected its own banner speaks for _Tabulka pro účetní_.

**A standing order never issues an invoice twice, and none it issued stays without its document.** The
number, the invoice and the plan's date are one transaction, so a run that dies in it has issued
nothing. One that dies later leaves an invoice without a PDF, and every run files the PDF of each
invoice _Plánovač_ issued that has none. Its render has a key made of the document's content, so the
file a dead run left on Drive is taken over and not made again. An invoice somebody edited while its PDF was made
keeps the document of the edit. A PDF that could not be filed is a failed run that names the invoice, and
the next run tries again
([log 0239](../../../docs/work-log/0239-a-standing-orders-run-files-every-missing-pdf-and-a-returned-e-mail-is-matched-by-address-too.md)).

**Whether the signer may sign is asked before that transaction and compared in it.** `scheduledAct()`
(`app/domain/scheduled-act.ts`) decides from the answer whether to issue, leave a draft or wait. When
somebody else was appointed while the service answered, the run issues nothing and the next one asks about
them. `recurrence_plans.owes_from` is the first day an invoice is owed for: the day the order was set
up, switched on or given another schedule. `recurrence_plans.waiting_since` holds the first unanswered check. A run that waits has failed, and
it still files the missing documents
([log 0244](../../../docs/work-log/0244-a-standing-order-signs-only-for-somebody-the-groups-still-name-and-waits-a-day-for-the-answer.md)).

**A returned e-mail finds its invoice by the number in its subject, or by its address and time**
(`app/domain/bounce-matching.ts`). Gmail's own notice has no number, so the invoice is the only one
e-mailed to that address in the days before it. Two of them, as after sending several invoices to one
customer at once, leave it undecided: nothing is marked, and the notice waits in the mailbox. A notice
older than the latest e-mail about the invoice says nothing of it.

**The backup is not the app's work.** The host copies the database every night into its bucket and keeps
a copy 35 days, whether the app runs or not
([log 0240](../../../docs/work-log/0240-the-host-backs-up-fakturace-every-night-and-a-database-that-is-gone-fails-the-run.md)).
A restore raises the numbers and pauses the standing orders by hand
([\_manual-database-restore.md](../../../docs/_manual-database-restore.md#restoring-fakturace)).

## Apps Script services

Every call but the group check is in the server kit's signed envelope (`signEnvelope()`), signed anew
for each try. A write carries a key of its act, so a repeated one answers with the first result, and
every call is tried twice: `/exec` answered 404 to about one call in seven while the script worked.
Each service has a secret of its own and only the Google scope it needs. The e-mails go through the
kit's `createMailer()`, the rest through `app/gas/signed-request.server.ts`; `app/gas/services.server.ts`
puts the three signed ones together, and the suite and `pnpm app:fake` have them in memory
(`app/gas/fake-services.server.ts`).

| Script                              | What for                                        | Decision and why                                                                                         |
| ----------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `SCRIPT__Auth__Group_Membership`    | whether an account is in the group              | kept: every app asks it                                                                                  |
| `SCRIPT__Mail__Send`                | sends an invoice or a reminder from the mailbox | kept: the apps' common mailer                                                                            |
| `SCRIPT__Mail__Bounces`             | lists the failures that came back to it         | kept: the kit's reply check answers only about a sender it knows, and a failure comes from a mail server |
| `SCRIPT__Drive__Invoice_Pdf`        | turns the document into a PDF and files it      | kept: Google's converter runs in Apps Script, and a token for Drive cannot start it                      |
| `SCRIPT__Sheets__Accounting_Export` | writes the accountant's sheet                   | retired: the app writes the sheet as its own account                                                     |
| `SCRIPT__Drive__Database_Backup`    | the copies of the database, never called        | retired: the host backs the database up every night (log 0240)                                           |
| `SCRIPT__Billing__Invoices`         | the old invoicing, which this app never calls   | retired at the go-live (#1956): the app does its work                                                    |

A document is served by the type its service says, which is `application/pdf` for the real one, with
`X-Content-Type-Options: nosniff`. The name of the file on Drive decides nothing, since whoever may
open the folder may change it. Only the fake app files and serves HTML.

The business register (ARES) is asked directly, without a key. `.env.example` names every variable
and which of them production starts without.

No call outside takes the request's `signal`, as in every Remix app here
([log 0157](../../../docs/work-log/0157-the-remix-apps-let-a-requests-work-finish-when-its-visitor-leaves.md)):
a visitor who leaves does not stop work that has started.

## The document

`invoice-document.server.tsx` draws the sheet as one HTML document with no address in it: Google's
converter fetches nothing, so the signature travels as a `data:` URI. The preview shows the same
sheet in an `iframe`.

## What is still its own

The frame of every page is drawn from `packages/ui`: the panel, the top bar, the messages, the sign-in
and the error pages. So are Nastavení with every page under it, _Váš podpis_, the pages that refuse
invoices, the customers with their _Opakování_, the list of invoices and every question about one. **A screen not redrawn yet stands in
`app/ui/old-look/`**, whose `[data-old-look]` alone carries the app's own tokens (`app/ui/tokens.ts`),
since their names are the shared ones with other values.

| Part                                                                                                      | Moves in |
| --------------------------------------------------------------------------------------------------------- | -------- |
| the screens inside the frame, the tokens (`app/ui/tokens.ts`), the components of `app/ui/` they draw with | #1954    |
