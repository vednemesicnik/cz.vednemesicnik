# 0249. Schůzky's people are those who signed in, and whom a meeting invites is a table of its own

- Date: 2026-12-30
- Issues: #2074, a part of #2047

## Context

Log 0246 said Schůzky first needs a row with an ID for each person before its Settings can keep the
shared record of changes, and #2047 read it as an ID for `people`. The row was there already, in
another table. `users` held who signed in, with an ID, and the administrators in a column of theirs.
`people` held whom the meetings invite, by address, guests included, with the name a guest typed. In
every other app `people` means those who signed in, and the server kit's stores and the record of
changes read it so.

Log 0225 had turned the kit's store of administrators down, since Schůzky's administrators were a
role of its users. The record of changes needs the kit's `people`, and with it the role is what it is
in every other app: a list of addresses beside the people.

## Outcome

- **`people` holds who signed in and `administrators` who administers**, in the server kit's shapes
  and on its stores. An account keeps the ID it had.
- **Whom a meeting invites is in `invited_people`**, the former `people` under a new name. A guest is
  only there.
- **A sign-in writes the name Google gave into both**, so a meeting keeps the name of its organiser
  after the sweep takes their row of `people`, a week after they signed in.

## What follows

- A column that names somebody who acted in the app refers to `people (id)`, and the sweep then keeps
  them by itself. `invited_people` is for a meeting's invitees alone.
- The sweep no longer keeps anybody for having a meeting: the meeting has the name. An address the
  directory does not name (log 0150) can therefore be invited for about a week after its owner signed
  in, no longer for as long as they have a meeting.
- Who added an administrator is not known of those from before this change. The server kit takes
  nobody for the first administrator, so Schůzky's list leaves the words out where it is not known.
- The tables: [apps/schuzky/docs/architecture.md](../../apps/schuzky/docs/architecture.md) § Data
  model.

## Turned down

- **One table for both, with an ID.** Guests would stand among the people the permanent record
  points at, one column would hold a name from Google and a name somebody typed, and the references of
  every invitation would have to be rebuilt.
- **`users` kept, and the server kit taught to read another table's name.** One app would then call by
  `people` what no other does.
