# 0146. Schůzky's night jobs read the calendar before they close, and delete by conditions in the statement

- Date: 2026-12-14
- Later: 0153
- Issues: #1360, #1429

## Context

Three jobs change or delete meetings at night with nobody watching: the event check at 2:00, closing and
cancelling at 2:30 and the deletion at 3:10. A run can be made up for in the morning, when people work
in the app, and the jobs do not wait for one another (log 0143).

## Outcome

- **Closing reads the event itself.** It does not rely on the check half an hour before. A calendar that
  does not answer leaves the meeting open for the next night and fails the run.
- **Closing waits in the organiser's queue.** The meeting queue is made once per app and shared by the
  actions and the job, so a change of the date under way is finished before the job decides.
- **The app cancels only with a warning `sent` on an earlier day** and counted for the meeting's present
  dates. The cancellation e-mails nobody.
- **Such a meeting is marked** (`meetings.is_abandoned`). The archive says why it ended, and its guests'
  links, over since the 14th day, do not open again for another 14 days as after an organiser's
  cancellation.
- **A meeting that had a date does not say so.** When somebody deleted its event and nobody chose another
  date, the sentence about no confirmed date would not be true.
- **Deletion never works from a list read before.** Each condition stands in its `DELETE`, all of them in
  one transaction. A meeting created in the last 12 months is never deleted: its event's date comes from
  the calendar, where anybody can mistype a year.
- **An unconfirmed vote stays a week after it was sent**, and longer while voting runs or can be extended.
  Its link is what tells a visitor who opens the e-mail the next morning that the vote did not count.

## What follows

- A meeting whose warning never leaves is never cancelled, and so never deleted. The reminders are then
  _S chybou_ every day and the banner says so.
- An event deleted by hand on the meeting's own day, with nobody opening the meeting before its end, leaves
  it _Proběhlo_ for good: the app learns only at night that the event is gone, not when it went.
- The meeting's 12 months count from the end of its event as the calendar held it, or from the
  cancellation.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Background jobs
  and [security.md](../../apps/schuzky/docs/security.md) § Personal data.

## Turned down

- **One night job that does all three**: a silent calendar would stop the deletion too, and the page could
  not say which of them failed.
- **Cancelling without the warning after some longer time**: the organiser would learn of it from the
  archive.
