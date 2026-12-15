# 0153. Schůzky's retention deletes a meeting's event before the meeting, and tells nobody

- Date: 2026-12-15
- Later: 0155
- Issues: #1453

## Context

A confirmed meeting is an event in the association's calendar with every invitee as a guest, and
everybody on the domain sees the guests' addresses and answers there (log 0152). The nightly retention
deleted the meeting's rows 12 months after it ended (log 0146), but not the event, so the addresses
stayed in the calendar with no end, against what the open link's form, every guest e-mail's footer and
[security.md](../../apps/schuzky/docs/security.md) § Personal data promise. A cancelled meeting has no
such event: the cancellation deletes it (log 0137).

## Outcome

- **The event goes first, the meeting second.** The retention deletes each due meeting's event with
  `sendUpdates=none`, in the meeting's queue, and only then the meeting, in a `DELETE` that checks again
  that the meeting is due and that the event is still its live one. The rest of the retention stays one
  transaction with every condition in its statement.
- **The event is deleted, not emptied of its guests.** Once the meeting is gone the app knows nothing of
  the event, so nobody could change it through the app, and its texts and Meet link would outlive the
  meeting.
- **An event already gone lets the meeting go**: a 410, or a 404 after which a read of the event finds it
  deleted or the calendar answering without it (log 0151's second question).
- **Anything else keeps the meeting, with all its data, for the next night** and fails the run: a calendar
  that does not answer or is not shared with the app, a refused delete, a lost answer. A lost delete that
  did land answers 410 the next night.
- **The guests get no e-mail.** Google documents `sendUpdates=none` as telling nobody; it was not tried
  with real mailboxes, since a 410 of a deleted event was tried in #1449 and nothing in the delete
  depends on more.

## What follows

- **A calendar deleted for good keeps its meetings**, the guests' data with them, and fails the retention
  every night, as it leaves them unmovable and uncancellable (log 0151). Sharing the calendar again
  mends a lost share; giving such an event up by hand is not built, since nobody has needed it.
- A silent calendar now stops the deletion of the meetings whose event has to go, which log 0146 kept the
  retention apart from the calendar to avoid; the other meetings, votes and names are still deleted.
- The guests on the domain lose the event from their own calendars with it.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Background jobs
  and [security.md](../../apps/schuzky/docs/security.md) § Personal data.

## Turned down

- **Taking the guests off and keeping the event** as a record of when the association met: nothing promises
  a record past 12 months, the guests' own copies go either way, and it needs a read, a `patch` under the
  `etag` and its 412, none of it tried.
- **Deleting the rows whatever the calendar says**: an address could then stay in the calendar for good
  with nothing left in the app to find it by.
- **Telling the guests** (`sendUpdates=all`): a cancellation e-mail a year after the meeting tells them of
  nothing that happened.
