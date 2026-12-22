# 0185. A query of the web waits for an open transaction, in the adapter, until Prisma does it

- Date: 2026-12-22
- Issues: #1667

## Context

`@prisma/adapter-better-sqlite3` 7.10.1 has one connection and takes its lock only when a
transaction starts. A query of another request made meanwhile ran inside the open transaction: a
write answered as saved was gone when that transaction rolled back, and a read saw what was not
committed. The Remix apps had the same trap (log 0113).

`better-sqlite3` is synchronous, so a transaction that waits on nothing but the database ends
before Node takes the next request: 40 statements took about 2 ms and the event loop did not turn
once. The web has twelve `$transaction` callbacks and none waits on anything else or uses the
outer client, so the loss needed two requests in the same turn. Nobody reported one.

Prisma fixed it the same way in prisma/orm#30701, merged on 30 November 2026 for 7.11. Only
development versions carry it, and no release date is known.

## Outcome

`createDatabaseAdapter` wraps Prisma's adapter in a queue. Every query, a read too, waits its turn,
and a transaction holds its turn until it commits or rolls back. The web's client and the tests'
database are both made with it, so no call has to remember anything.

## What follows

- A `$transaction` callback uses only the client it is handed and waits on nothing but the
  database. A query of the outer `prisma` in it waits on itself until the transaction's timeout,
  and the whole web waits with it (`apps/web/AGENTS.md` § Traps).
- Waiting costs nothing measurable: 5,000 reads took 120 ms in a row and 142 ms at once, against
  126 and 131 ms without the queue.
- With 7.11 the wrapper goes and `PrismaBetterSqlite3` is used directly. Its test stays and holds
  Prisma to the same behaviour.

## Turned down

- **Letting reads through.** They would see what is not committed, or need a connection of their
  own and a way to tell a read from a write by its SQL.
- **A second connection for transactions.** The driver is synchronous: a write that meets the
  lock would stop the whole process, the transaction it waits for included, and then fail.
- **A `pnpm patch` with Prisma's fix.** The same behaviour as an edit of two built files that
  nobody can read.
- **A development version of 7.11** in production.
- **A client extension.** It cannot tell a query inside a transaction from one outside without
  Prisma's internal fields.
- **`oneAtATime` of the server kit.** It is keyed by the Remix apps' database and has to be called
  at every write.
- **A guard that refuses the outer client inside a callback at once.** More code around
  `$transaction` for a mistake that shows the first time the callback runs.
