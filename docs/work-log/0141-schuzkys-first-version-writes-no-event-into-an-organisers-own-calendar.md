# 0141. Schůzky's first version writes no event into an organiser's own calendar

- Date: 2026-12-13
- Issues: #1357, #1300

## Context

The review of the first design let the organiser choose, for each meeting, between the association's
calendar and their own (decided 23 Nov 2026, finding P-11 in
[review-2026-11-23.md](../../apps/schuzky/docs/review-2026-11-23.md)). The reason was that the
answers to an event in _Schůzky spolku_ are seen by the managers of that calendar, not necessarily
by the organiser. Logs 0134 and 0139 left room for that choice.

Planning #1357 found the reason weaker than it read:

- The organiser is always a guest of the event. By Google's guides an answer is passed on to every
  guest's copy, and guests see the guest list unless the event hides it. Nobody has checked it with a
  real calendar.
- The event of a meeting that had an open link does hide the list, so the organiser sees nobody
  else's answer there. Google's Android help says the same of events above 50 guests.
- An organiser moves, edits and cancels a confirmed meeting in Schůzky (#1381, #1386, #1396), without
  any right to the association's calendar.

The price would be a refresh token to every such organiser's personal calendar, and a second owner of
the event in every path that reads, moves, edits or deletes it.

## Outcome

Every confirmed date becomes an event in _Schůzky spolku_, written as `schuzky.app@`. The app asks no
person for access to their calendar and keeps no token of theirs. #1357 stays open outside
`schuzky-v1.0.0`.

## What follows

- **One check decides it**, in #1300: whether an invited organiser without rights to _Schůzky spolku_
  sees the others' answers in an ordinary meeting. If so, #1357 closes as not planned.
- **If not, the app shows the answers itself first.** It reads the event on every visit already, so
  that takes no token, and it covers meetings that had an open link too.
- **If the choice is built after all**, the plan starts from what this one found: the event keeps the
  calendar it was made in; the access token is fetched before the pending attempt is written; an
  attempt whose token died after the insert was sent stays unknown, since dropping it by time would
  invite everybody twice; disconnecting needs a page of its own, because Settings are for
  administrators; and revoking a token ends, by
  [Google's documentation](https://developers.google.com/identity/protocols/oauth2/web-server), that
  account's grants for every client of the same Cloud project.
- `calendar_events.calendar` still allows `organiser`, and nothing writes it.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Identities and
  § Confirming a date, and in [security.md](../../apps/schuzky/docs/security.md) § Calendar data.

## Turned down

- **Building it for the first version.** Three pull requests and people's tokens, for a need the
  invitation probably meets.
- **Dropping it for good.** The answer rests on Google's documentation alone.
