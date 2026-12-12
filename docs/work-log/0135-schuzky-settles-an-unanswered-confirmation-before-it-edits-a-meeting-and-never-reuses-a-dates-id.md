# 0135. Schůzky settles an unanswered confirmation before it edits a meeting, and never reuses a date's id

- Date: 2026-12-12
- Issues: #1356

## Context

#1356 lets the organiser edit a meeting and invite more people while it votes. Log 0134 leaves a
confirmation whose answer was lost as a pending row, and its retry sends the same event again as it
was. An edit saved in between could remove the date of that event, and the retry would then invite
everybody to a date the meeting no longer has.

Dates were rows with SQLite's own ids, which it gives again after the highest row is deleted. An
open voting page, a pending vote from the open link or a confirmation would then point at another
date.

## Outcome

- **A save or an invitation first asks the calendar about a pending confirmation** (`settle()`).
  An event that exists confirms the meeting, and nothing is saved. A deleted event, or one still
  missing five minutes after the attempt, no longer counts, and the write drops the attempt in its
  own transaction. Otherwise nothing is saved and the form comes back as it was typed.
- **Everything is checked again inside the transaction**: the state, the pending attempt by its id
  and time, what the first vote locks, the 60 invitees and the 300 e-mails. The call to Google
  stays outside it, since the app has one SQLite connection.
- **The edit form says how it was drawn**, with or without votes and with which dates. The server
  tells from it what the organiser changed and what happened meanwhile, and never reads a form
  drawn before the first vote as a request to remove dates people have voted on.
- **A date added by an edit gets a random id** below 2^48. A date is never changed, only removed
  and added.
- **A vote from the open link whose every date is gone is not recorded.** The person still becomes
  an invitee, and an earlier vote stays.

## What follows

Cancelling (#1383) has to settle a pending confirmation the same way, or the event outlives its
meeting. So does moving a confirmed meeting to another date (#1381). The current state is in
`apps/schuzky/docs/architecture.md` § Confirming a date and § Data model.

## Turned down

- **Blocking edits until the organiser confirms again.** A calendar that stays silent for a day
  would lock the meeting, and the organiser could not even correct its place.
- **Letting the save through and dropping the attempt at once.** The insert may still be on its way,
  and Google sends its invitations as soon as it lands.
- **`AUTOINCREMENT` on the dates' table.** It gives the same guarantee, but SQLite adds it only by
  rebuilding the table the votes refer to.
- **A version number of the meeting in the form.** Every vote would have to raise it, and a save of
  the title would then fail because somebody voted.
