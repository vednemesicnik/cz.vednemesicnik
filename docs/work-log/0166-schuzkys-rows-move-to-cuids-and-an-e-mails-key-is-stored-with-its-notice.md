# 0166. Schůzky's rows move to CUIDs, and an e-mail's key is stored with its notice

- Date: 2026-12-17
- Issues: #1536, #1539

## Context

Schůzky was built on `id INTEGER PRIMARY KEY` before the Remix apps' conventions moved into the
server kit (log 0165). It had eleven counted tables, `votes` keyed by two integers, four booleans
without their `CHECK`, `ORDER BY id` as the order of writing and keys from `randomUUID()`.
Production holds its rows, so the move has to carry every one.

Two facts did not show in #1539. The mail service's idempotency key of every e-mail was
`{key}:{kind}:{noticeId}`, made again from the row on each attempt (log 0147). A `pending` notice
that the reminders send again after the deploy would then get a key the service has never seen,
and go twice. `pending_votes.choices` also holds slot IDs inside JSON, where no `REFERENCES`
reaches.

## Outcome

**One migration, `20261225120000_cuid_row_ids`, rebuilds every table that has a counted ID or
refers to one.** It works as Publikace's and Portál's do. Each table goes through a map, the rows
are copied in their old order, and `down.sql` numbers them again by `rowid`, except `notices`,
which get back the ID their `mail_key` carries, a notice written since numbered after them. Inside
it:

- the four booleans gain their `CHECK`;
- the slot IDs that key `pending_votes.choices` go through the slots' map;
- `event_detail_changes` keeps its UUIDs, because each one travels in its event in Google Calendar.

`app/data/cuid-row-ids-migration.server.test.ts` migrates a seeded database through it and back.
`app/data/schema-conventions.server.test.ts` expects no departure.

**An e-mail's key is stored with its notice.** `notices.mail_key` is written once, in the insert
of the row (`insertNotice()`), and every attempt sends it as it is. Migrated rows get the key they
were sent under, `{meeting key}:{kind}:{old id}`, so an e-mail in flight across the deploy is
dropped as a repeat. New rows keep the same shape with the CUID in place of the integer.

**The code follows.**

- Every insert passes `newRowId()`.
- Every ID from an address or a form passes `isRowId()`, `rowIdParam()` in Settings, and the kit's
  integer `idParam()` is gone.
- The order of writing is `rowid`.
- Every form key, run key and Meet request ID comes from the kit's `newKey()`.
- The kit's `createLimitStore()` requires the app's `newId`, now that Účty (#1538) passes it too.

**`calendar_events.starts_at` and `ends_at` stay the Prague wall clock.** An event is one of the
meeting's dates, like `slots.starts_at`, not an instant, so it is not `stamp()`ed. The server kit's
`docs/migrations.md` § Writing the SQL now says so for any such time.

## What follows

A page open across the deploy sends integer IDs, which are answered as IDs no row has: a vote
form is drawn again and a dialog finds nothing to remove. Every Remix app now keys its rows by CUIDs.
An e-mail's key is now data. A change of its shape applies to new notices only, and a migration
that rebuilds `notices` carries `mail_key` over as it is.
[`apps/schuzky/docs/architecture.md`](../../apps/schuzky/docs/architecture.md) describes the state.

## Turned down

- **Making the key from the new CUID**: a notice `pending` across the deploy would go twice.
- **Translating the old key in `noticeKey()` by a lookup of the old ID**: it keeps the old integer
  alive in the code for good, where one column holds it as data.
- **Keeping `notices` on `AUTOINCREMENT`** for the key's sake: it departs from the conventions the
  schema test holds, and a stored key no longer needs it.
