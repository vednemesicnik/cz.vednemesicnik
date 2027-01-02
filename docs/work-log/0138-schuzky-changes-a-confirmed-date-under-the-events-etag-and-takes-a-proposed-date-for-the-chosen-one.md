# 0138. Schůzky changes a confirmed date under the event's etag, and takes a proposed date for the chosen one

- Date: 2026-12-12
- Issues: #1381
- Later: 0254

## Context

The association's calendar is shared with the domain only to see, so an organiser cannot move the event
of a confirmed meeting there by hand. #1381 lets them move it in Schůzky, to another of the proposed
dates.

A change can lose its answer, as an insert and a delete can (logs 0134, 0137). And two changes of one
event can meet: from two tabs, or from a person who manages the calendar.

Log 0134 read every moved event as _změněno v kalendáři_. After a lost answer the app would find its
own change that way, and say it of a date the organiser had chosen.

## Outcome

- **The same event moves first, the meeting's date second**, by `events.patch` with `sendUpdates=all`.
  Google tells everybody once, and the app sends nothing.
- **The change carries the `etag` of the event just read** (`If-Match`). Google refuses it when the
  event has changed since, so a late or repeated change never overwrites a newer one. The app then
  reads the event and decides again.
- **No intent is written before the call**, unlike a delete's. A deleted event does not say who deleted
  it, while a moved one shows its date. After a lost answer the app reads the event once: the new date
  proves the change, the old one proves nothing yet, and the change can be sent again at once.
- **An event that stands exactly on a proposed date has that date for the chosen one**, whoever moved
  it. _Změněno v kalendáři_ stays for any other time.
- **The form carries the date the organiser saw.** When the event stands elsewhere, nothing is sent.
- **The changes and the cancellations of one meeting share one queue in the process.** A cancellation
  without an answer refuses a change. A change without an answer does not hold a cancellation back.

## What follows

#1386 (the title, description and place of a confirmed meeting) uses the same `change` of the calendar,
its answers and the queue. That `patch` obeys `If-Match`, and what a new time does to the guests'
answers, is to be checked with the real adapter (#1300); if `patch` ignored it, the app would need a
written intent after all. The nightly jobs (#1360) read the event of every confirmed meeting before they
call it past, since the event may have moved to a later day. The current state is in
`apps/schuzky/docs/architecture.md` § Changing a confirmed date.

## Turned down

- **Deleting the event and inserting another.** Everybody would get a cancellation and a second
  invitation, and Meet a new link.
- **A change without the `etag`.** A change still on its way could undo a later one.
- **A written intent and a lasting notice on the page**, as after a delete. The date is the largest line
  on the page, and the next read corrects it.
- **Offering a date that was not proposed.** Nobody has voted on it; that is a new meeting.
