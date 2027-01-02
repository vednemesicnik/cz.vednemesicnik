# 0253. Schůzky's events stand in the own calendar of its mailbox, so Google writes from it

- Date: 2027-01-02
- Issues: #2107, #2108

## Context

Schůzky wrote to people from two addresses: its own e-mails from `schuzky@`, and Google's invitation
to a confirmed meeting from `schuzky.app@`, the account that is there for the app's work with Google
and that nobody should meet. The app inserted the events as that account into a shared calendar of
nobody in particular, and the Calendar API has no field for the sender.

Google says that an invitation comes from the organiser's address, and that the organiser is the
owner of the calendar. Whether that holds for events written through the API by another account was
tried on 2 Jan 2027: a guest on the domain got the invitation, a change and the cancellation from
`schuzky@`. A guest with a Gmail address got no e-mail of that event, and the cancellation of another,
made by hand in the same calendar, came from `schuzky@` too. The answers
are in [google-workspace.md](../../apps/schuzky/docs/google-workspace.md#calendar-events).

The same trial corrected log 0152: the Gmail guest who got no e-mail of a change had those e-mails
off in their own calendar. `sendUpdates=all` promises no e-mail to a guest who uses Google Calendar.

## Outcome

- **The association's calendar is the own calendar of `schuzky@`**, shared with `schuzky.app@`. The app
  still calls Google only as `schuzky.app@` and holds no credentials of the mailbox.
- **Of the calendars that are somebody's own on the domain, Settings offers this one alone.** Its
  address is made from the domain, as the mailbox's card in Settings makes it; no variable names it.
- **An administrator switches by picking it**, not a deploy. Meetings confirmed before stay in the
  calendar they were written into (log 0151), with its sender.

## What follows

- The calendar used before stays shared until the retention has stripped its last meeting, 12 months
  after that meeting ended.
- A reply to Google's e-mail still goes to `schuzky.app@`, which nobody reads: its `Reply-To` is the
  account that wrote the event, and the API has no field for it.
- `If-Match`, a change of the texts alone and the retention's strip were not tried in this calendar.
  A meeting changed after the switch shows the first two; the strip first runs there 12 months after
  the first meeting confirmed into it.
- The association's calendar depends on the account `schuzky@`, as log 0149 did not want it to depend
  on a technical one. It is accepted: the app cannot send its e-mails without that account either, and
  nothing else gives Google's e-mails its address.
- Who gets no e-mail from Google gets none at all, since the app sends nothing once a date is
  confirmed. Whether it should is #2108.

## Turned down

- **An alias of `schuzky.app@`**: Google sends calendar invitations from the primary address only.
- **Connecting `schuzky@` as a second Google account**: the app would hold another token, and one of an
  account with a mailbox.
- **A reminder on the event, so that every guest gets an e-mail**: reminders belong to each person, and
  a guest never gets the organiser's.
