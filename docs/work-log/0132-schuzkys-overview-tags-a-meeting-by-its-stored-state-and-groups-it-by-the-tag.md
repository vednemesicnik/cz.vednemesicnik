# 0132. Schůzky's overview tags a meeting by its stored state and groups it by the tag

- Date: 2026-12-11
- Issues: #1353
- Later: 0133

## Context

The overview at `/` and the archive at `/past` (#1353) are the first pages that list many
meetings, each with the tag `apps/schuzky/docs/product.md` § Meeting states gives it for the
viewer. They come before the issues that move a meeting out of _Hlasuje se_. #1354 decides
whether _Vyberte termín_ is written when the deadline passes or is read from the deadline. #1355
writes _Potvrzeno_ and the confirmed date, #1356 the cancellation, and #1360 _Proběhlo_ and the
automatic cancellation. So nothing today produces a row for the archive or for _Potvrzené_.

## Outcome

- **One tag function serves both pages.** `statusFor` in `apps/schuzky/app/domain/votes.ts` takes
  the meeting's stored `state` and deadline and the viewer, and `/m/{key}` reaches it through
  `meetingStatusFor`. The tag follows the stored `state`. The overview does not derive _Vyberte
  termín_ from a passed deadline: it would say so while `/m/{key}` still says _Hlasuje se_ and
  still takes votes.
- **The overview's group follows from the tag.** `waiting` is _Čeká na vás_, `running` is _Hledá
  se termín_ and `done` is _Potvrzené_ (`apps/schuzky/app/domain/overview.ts`). The panel's count
  is the size of _Čeká na vás_. _Proběhlo_ and _Zrušeno_ are listed in the archive only.
- **_hlasovalo X z Y_ follows the hidden-votes rule** of log 0127: it shows only to the organiser,
  or when the votes are visible. `canSeeVotes` in `votes.ts` decides it for both pages.
- **The rows show only what is stored.** The archive is ordered by the meeting's latest proposed
  date and has no confirmed date, cancellation date or reason line yet. A missing field means
  "not stored yet", never something false.
- **A person's meetings are found by their invitee address**, with an index on `invitees.email`.
  The organiser is always an invitee, and a guest's meetings never show there.

## What follows

- #1354 changes the tag in `statusFor`, and both pages follow. `overviewEntry` picks the row's
  line by the stored `state` too, so a _Vyberte termín_ read from the deadline needs the same
  change there, or the tag and the line disagree.
- #1355, #1356 and #1360 add their fields to `MeetingSummary` in
  `apps/schuzky/app/data/meetings.server.ts` and to the row's line. #1355 and #1356 should also
  order the archive by the confirmed date or the cancellation time.
- The current state is described in [product.md § Meeting states](../../apps/schuzky/docs/product.md#meeting-states).

## Turned down

- **Reading _Vyberte termín_ from the deadline now**: the overview and the meeting page would
  disagree until #1354.
- **A group per state**: the drawing (`11a`) groups by what the viewer has to do, which is what
  the tag already says.
