# 0152. Everybody on the domain sees Schůzky's guests, and a page counts its time from its request

- Date: 2026-12-15
- Later: 0153, 0253
- Issues: #1450, #1443, #1357, #1453

## Context

After #1449 the app wrote events into the real calendar (log 0151), but what guests, colleagues and a
manager editing by hand get still rested on Google's documentation, and a page that sends many
e-mails had been timed only against fakes. #1450 tried it on 15 Dec 2026 with a guest on the domain
and one with a Gmail address, in Google Calendar, Gmail and Apple's Calendar, and with a second
calendar shared with `schuzky.app@`. Every test event was cancelled afterwards. The answers are in
[google-workspace.md](../../apps/schuzky/docs/google-workspace.md#calendar-events).

`security.md` promised that a guest's address is the organiser's alone, and the open link's form said
so to every visitor.

## Outcome

- **Everybody on the domain sees each guest's address and answer** in the association's calendar,
  invited or not, and the hidden guest list of an open link's meeting hides the guests from each
  other only. The calendar stays shared with the domain in full (the user's decision of 14 Dec 2026):
  the members are the association's own people. What changed is the promise: `security.md`,
  `product.md` and the open link's form (copy thread `wox30jfo`) say who sees the address, in the app
  and in the calendar, and from when.
- **#1357 is not needed.** An invited organiser sees the other guests and their answers in their own
  calendar, as every guest of an ordinary meeting does; in an open link's meeting they read them in
  the association's calendar.
- **A page's e-mails start at most 40 seconds after its request began**, not 30 after the first
  e-mail: the groups, the directory, a new token and the calendar may take 35 seconds before the
  first one, and a send gives up after 15, so only a count from the request keeps the page under the
  proxy's minute. A real page took under a second.
- **A description escapes `<` and `>` only.** Apple's Calendar shows `&amp;` as it stands and breaks
  a link that carries it, while a lone `&` reads as typed in Google Calendar and Gmail.
- **The lesser right is enough.** `writerWithoutPrivateAccess` confirms, changes, moves and cancels
  the app's events; the private property survives an edit by hand; a calendar shared with the
  account is listed only once it accepts. Nothing in the code changed for these.

## What follows

- Deleting a meeting leaves its event, with the guests' addresses, in Google Calendar with no end:
  #1453 deletes it with the meeting, before v1.
- A Gmail guest whose Gmail takes invitations only from known senders gets no e-mail of a change, but
  sees it in their calendar. The app cannot change that; it is Google's delivery.
- Whether a group's member outside the domain comes back with an address, and how a calendar without
  Meet is listed, stay untried: no group the app can read has such a member, and every calendar of the
  tenant allows Meet (#1454).

## Turned down

- **Private events** (`visibility: private`): they hide the title from colleagues too, against the
  overview the calendar is shared for, and need the full right.
- **Narrowing the domain's view to free/busy**: colleagues would lose the overview.
- **Escaping `&` too** (as before): it breaks the description in a calendar that is not Google's,
  for nothing in Google's own.
