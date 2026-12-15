# 0154. Schůzky counts a group's member of type OTHER as a person, and a calendar without Meet is not to be had

- Date: 2026-12-15
- Issues: #1454, #1450

## Context

Two of Google's answers stayed untried after #1450 (log 0152), because the tenant had nothing to try
them on: whether a group open to the domain gives a member outside the domain with its address, and
how a calendar without Meet is listed. `google-groups.server.ts` took a member as a person only when
its `type` was `USER`, and refused the whole group for any other type, as it does for a member that is
the whole domain.

#1454 tried both on 15 Dec 2026 as `schuzky.app@`, with a group made for the test (its members and
their addresses shown to the whole organisation, one member on the domain and one outside it), deleted
since.

## Outcome

- **A member outside the domain comes as `OTHER` with its address**, not as `USER`. Settings refused
  the test group as one whose members the domain cannot see, so every group with a member outside the
  domain could never be invited. The app now counts a member of type `OTHER` as a person when its
  address is outside the domain, and invites it as a guest; an `OTHER` on the domain or without an
  address still refuses the group, since nobody has seen what it would be.
- **A calendar without Meet is not to be had here.** `calendarList` gives `hangoutsMeet` for every
  calendar the account sees, Google's public calendar of holidays included, so what it lists seems to
  follow what the account may use rather than whose calendar it is. Meet turned off for
  `schuzky.app@` would then most likely show the refusal (not tried), and that would take Meet from
  every meeting. The refusal stays tried with a kind of conference no calendar allows (#1449).

The answers are in [google-workspace.md](../../apps/schuzky/docs/google-workspace.md) § The calendars
to choose from and § Directory.

## What follows

- Whether a Gmail account outside the domain comes as `OTHER` too was not tried; the app takes either
  `USER` or `OTHER` from outside the domain, so it does not matter to it.
- A group's _Who can view member email addresses_ was the whole organisation in the test; whether a
  narrower one hides the address of a member outside the domain is untried.

## Turned down

- **Sharing a personal calendar with `schuzky.app@`** to find one without Meet: Google's own calendar
  of holidays already lists Meet, so a personal one would most likely too.
