# 0136. Schůzky cancels a meeting past the daily e-mails, and keeps the date it had

- Date: 2026-12-12
- Issues: #1383

## Context

The organiser could not call a meeting off. #1383 comes in two parts: before a date is confirmed,
where the app tells people by e-mail, and after it, where deleting the event makes Google tell them.
This entry is about the first.

Two earlier mechanisms stand in its way. A confirmation whose answer was lost may still have made its
event (log 0134), and every e-mail the app writes is checked against the organiser's 300 a day.

## Outcome

- **Cancelling settles a pending confirmation first**, as an edit does (log 0135), and nothing is
  cancelled while the calendar has not said. The transaction then asks again for a meeting that votes
  or waits for its date, with no attempt besides the one just settled. The table of moves alone would
  not do: it lets a confirmed meeting into _Cancelled_ too, and its event would stay in the calendar.
- **The cancellation's e-mails are written past the 300**, and count in it. One goes to everybody
  invited but the organiser, once, since cancelling is final.
- **The event's row outlives the cancellation**, a tombstone included. `dateHad()` answers which date
  the meeting had, for its page, its e-mail and the archive alike.
- **`meetings.cancelled_at` is stored**, because the guests' 14 days and the archive's order both count
  from it.

## What follows

Cancelling a confirmed meeting (#1383, the second part) finishes through the same write. A meeting
cancelled by time (#1360) has to set `cancelled_at` too. The current state is in
`apps/schuzky/docs/product.md` § Meeting states and `apps/schuzky/docs/security.md` § The app as a mailer.

## Turned down

- **Refusing the cancellation when the day's e-mails would not cover everybody**, as an edit is
  refused. People would come to a meeting that does not take place.
- **Cancelling without telling those the cap leaves out.** The organiser would have to know whom to
  write to.
- **Cancelling over an unsettled confirmation and deleting the event later.** Google sends its
  invitations as soon as the event lands, after the app has said there is no meeting.
- **Asking for a reason.** The organiser can write it themselves, and replies to the e-mail go to them.
