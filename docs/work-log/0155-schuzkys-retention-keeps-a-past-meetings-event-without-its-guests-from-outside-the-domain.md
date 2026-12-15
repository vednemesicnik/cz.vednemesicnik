# 0155. Schůzky's retention keeps a past meeting's event without its guests from outside the domain

- Date: 2026-12-15
- Issues: #1463

## Context

Log 0153 had the nightly retention delete a past meeting's event before the meeting, 12 months after
it ended. That also took the meeting out of the own calendar of every member who was invited. The
association's administrator asked for the opposite: the calendar should keep a past meeting as the
association's record of when it met and whom from the domain it invited. The calendar shows who was
invited, not who came, since the app does not track attendance. Only the people outside the domain
should come off.

0153 had turned this down for three reasons. Nothing promised a record past 12 months: the request
answers that. The read, the `patch` under the `etag` and its 412 were untried: this work builds and
tries them. The event's texts and Meet link would outlive a meeting the app no longer knows: emptying
the description takes the meeting's text and dead link with it, and what remains is the event's own.

## Outcome

- **A past meeting's event stays, stripped.** In the meeting's queue, `Calendar.strip` reads the
  event's `status,etag,description,attendees`. It then patches the event under that `etag` with
  `sendUpdates=none`, keeping only the guests on `AUTHORIZED_DOMAIN` and emptying the description.
  Only then does the meeting go, as before. Tried with the real Google on 15 Dec 2026: a guest
  outside the domain gets no e-mail and keeps their own copy of the event, which is theirs.
- **The kept guests go back whole.** Google replaces the whole list of guests on a patch, so the
  adapter sends back each kept one exactly as it was read, `responseStatus` included. That is why
  the read and the patch are one adapter call, with the domain rule handed in as a predicate, rather
  than a read and a `change` in the job.
- **A booked room stays**: a room is no guest.
- **No patch when there is nothing to take off.** This is also how a lost patch that landed is found
  the next night.
- **A 412, a silent or unshared calendar, a refused patch or a lost answer** keep the meeting with all
  its data and fail the run, as the delete did. An event already gone lets the meeting go.
- **A cancelled meeting is unchanged.** Its event went with the cancellation (log 0137), and the rare
  one left is still deleted with `sendUpdates=none`: a meeting that did not happen is no record.

## What follows

- Past 12 months the calendar holds the title, time, place, Meet link, organiser and invitees on the
  domain: the association's own accounts. A past event's Meet admits somebody from outside only on a
  member's approval. Once the meeting is gone the event is the calendar's, like one made by hand.
- The open link's form and the confirmation e-mail now say that the deletion is the app's: an address
  on the domain stays on a past meeting's event (copy thread `z4azfg08`).
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Background jobs,
  [security.md](../../apps/schuzky/docs/security.md) § Personal data and
  [google-workspace.md](../../apps/schuzky/docs/google-workspace.md) § Calendar events.
- A reason to revisit: a member asking to leave the record, or Google treating a `none` patch
  differently from what was tried.

## Turned down

- **Keeping everything longer and erasing on request**: GDPR's storage limitation stands beside the
  right to erasure, and every guest e-mail already promises that the address goes with the last
  meeting.
- **A `read` and a `change` in the job**: the domain types would have to carry Google's attendee
  objects whole for the answers to survive the patch.
