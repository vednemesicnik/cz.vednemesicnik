# 0113. The Remix apps run every write one at a time, one queue per database

- Date: 2026-12-05
- Issues: #1208

## Context

Each Remix app holds one `node:sqlite` connection through `remix/data-table`. On it, a second
`BEGIN` while another transaction is open fails with _cannot start a transaction within a
transaction_, and a lone write in the meantime joins the open transaction and rolls back with it.
Účty found this while building #1178 and queued its own stores' writes on one promise chain for
the process (log 0106). Publikace's stores and the kit's session storage, in both apps, wrote
outside any queue.

`@remix-run/data-table-sqlite` drives the connection synchronously, so a transaction whose body
awaits only the database settles before Node takes the next request. Two writes collide only
when one handler starts them in the same tick, or when a transaction waits on something outside
the database. The queue guards that trap for the next change rather than a failure seen in
production.

## Outcome

`oneAtATime(database, run)` lives in `packages/server-kit/database.server.ts`, keyed by the
database the app opened. Every transaction and every write of Publikace's and Účty's stores, and
of the kit's session storage, goes through it. A store method wraps its own statement or
transaction. Nothing inside the chain waits on another call of it, nor on Drive, the Mailer or
anything but the database. Each app's suite starts two transactions in the same tick and shows
that both commit.

## What follows

- Publikace and Účty share a process but never wait on each other's writes.
- Reads are not queued. Under the rule above, no transaction stays open across a request's
  turn, so a read cannot see another request's uncommitted rows.
- A transaction that comes to need a network call has to take it outside the chain: call it
  before, and write what it returned after. A call inside the chain holds every writer of the
  app.
- The apps' guides carry the trap (_One transaction at a time_ in `apps/publikace/AGENTS.md`
  and `apps/ucty/AGENTS.md`).
- A second connection, or a driver that runs asynchronously, would be a reason to revisit this.

## Turned down

- **One chain for the process in the kit**, as Účty had it. The host runs the apps side by side,
  and Publikace's writes would wait on Účty's for no reason.
- **A queued `Database` that wraps `exec` and `transaction`.** It would be one place that nobody
  can forget, but data-table's API is wide, and the wrapper would have to tell writes from reads
  by the SQL text. It would also queue single statements rather than a store's step, such as
  counting and recording the public e-mails.
