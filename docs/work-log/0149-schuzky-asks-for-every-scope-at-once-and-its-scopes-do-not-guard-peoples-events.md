# 0149. Schůzky asks for every scope at once, and its scopes do not guard people's events

- Date: 2026-12-14
- Later: 0151
- Issues: #1440, #1300

## Context

Schůzky calls Google as `schuzky.app@`, which an administrator connects once. The directory, the
choice of the calendar and the calendar itself come in issues of their own (#1441–#1443), each with
a scope the one before did not need. #1440 named five scopes and took them for the reason the app
can never read a person's events.

Google's reference says otherwise. `calendar.events` covers every calendar the account can see, so
it would read the events of anybody who shares them with the domain. And `calendar.freebusy`, the
scope the issue named for free/busy, is described as the availability in one's own calendars.

## Outcome

**The consent asks for all five scopes at once, and the app refuses the account without any of
them.** Free/busy uses `calendar.events.freebusy`, described as covering the calendars one has
access to. **What keeps people's events unread is how people share their calendars and that the app
never asks, not the scopes**, and `security.md` says so.

## What follows

- The account is connected once for the whole of #1300. A change of the list in
  `app/domain/app-account.ts` refuses nothing by itself: the stored token keeps its old scopes until
  somebody connects the account again, so such a change has to ask for it.
- That a colleague's free/busy answers under `calendar.events.freebusy` is proven by the first real
  query (#1443).
- The app works with any missing scope alike, so the page has one sentence for all of them and the
  log names which it was. A scope the app could do without would be a reason to name it on the page.
- The scopes and where each was checked are in
  [google-workspace.md](../../apps/schuzky/docs/google-workspace.md#the-app-accounts-scopes).

## Turned down

- **`calendar.events.owned`**, which would be a real barrier: `schuzky.app@` would have to own the
  association's calendar, which then depends on a technical account instead of the association's.
- **Each scope with the issue that needs it**: the account would be connected three times, each time
  by hand.
