# 0137. Schůzky writes that it deletes an event before it does, and lets Google tell of a confirmed meeting's end

- Date: 2026-12-12
- Later: 0254
- Issues: #1396, #1383

## Context

A confirmed meeting is an event in the association's calendar, so cancelling it deletes the event
(log 0136 covers the cancellation before a date is confirmed). Two things made it more than one call.

A delete can lose its answer, as an insert can (log 0134). The app reads a confirmed meeting's event
at every visit and takes a deleted one for somebody's change in the calendar: the meeting goes back to
waiting for its date. The organiser's own delete would look the same.

And somebody has to tell people. Google does when it deletes the event with `sendUpdates=all`, but an
event deleted in the calendar by hand may have gone silently, and Google does not say which it was.

## Outcome

- **The intent is written on the event's row before Google is called.** A reader that finds the event
  deleted finishes the cancellation when the intent stands, also past the event's end, and only
  without one sends the meeting back to waiting. An event still there 5 minutes after the intent means
  the delete failed, the same time a lost insert is given.
- **Google tells of a confirmed meeting's end, and the app stays silent**, unless it learns that the
  event went without a delete of its own: a 410 with no earlier one unanswered.
- **A 404 is a failure.** The app may have lost the calendar, and a meeting cancelled on that account
  would leave its event with everybody invited.
- **Cancelling looks at the meeting again instead of failing** when it moved under the request: a
  pending confirmation that made its event is cancelled as a confirmed meeting, and a meeting whose
  event was deleted by hand as one waiting for its date.
- **A reader does not wait for the request that sent the delete.** It finishes the cancellation as soon
  as it sees the event gone, and the request, when it learns that the event was gone before it, still
  writes the app's e-mails.
- **The cancellations of one meeting wait for each other in the process.** Two overlapping deletes that
  Google both refuses would otherwise leave an attempt on record as unanswered that was not.

## What follows

Moving a confirmed meeting (#1381) and editing it (#1386) have to refuse while a delete is
unanswered: `isCancellationPending()` in TypeScript, `DELETE_PENDING` in SQL. The nightly check (#1360)
reads the event through the same `keepHonest()`, so it finishes a cancellation nobody came back to.
What Google really answers to a delete is to be checked with the real adapter (#1300). The current
state is in `apps/schuzky/docs/architecture.md` § Cancelling a confirmed meeting.

## Turned down

- **Cancelling the meeting first and deleting the event after.** A failed delete would leave people with
  an invitation to a meeting the app calls cancelled.
- **The app's own e-mail beside Google's.** Everybody would be told twice.
- **A reader waiting until the request must have timed out** before it finishes a cancellation. It would
  show _Potvrzeno_ for a minute over an event that is gone.
- **Reading the event once more after a lost answer**, in the same request. The delete may still be on
  its way, so an event that is there proves nothing yet.
