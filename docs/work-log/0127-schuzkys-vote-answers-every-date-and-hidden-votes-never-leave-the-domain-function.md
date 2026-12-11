# 0127. Schůzky's vote answers every date, and hidden votes never leave the domain function

- Date: 2026-12-10
- Issues: #1351

## Context

Voting (#1351) is the first issue in which an invitee writes anything into a meeting. The canvas
(`13a`–`13f`) and `apps/schuzky/docs/product.md` § Votes say what a vote is and who sees it. They
leave four things open:

- an incomplete vote;
- a non-voter's cell before free/busy exists (#1358);
- a tie with no _Můžu_ at all;
- where turning hidden votes back on is refused, while no screen can turn them on yet. The editor
  is #1356.

## Outcome

- **A vote answers every date.** One that leaves a date without a choice is refused with 400. The
  page comes back with the choices made, and _Vyberte jednu z možností._ under each date left out,
  heard with the date it belongs to. The page's strings the earlier thread `sbgb7er0` had not
  settled went through the copywriter in `jsp4qdwn`. The form uses
  `noValidate`, as every form of the Remix apps does. A date added after a vote (`13f`) is the one
  way to have a vote without a choice for some date.
- **A vote is saved whole**: the invitee's rows in `votes` are replaced in one transaction. Every
  save sets `invitees.voted_at`, which _Odesláno …_ shows.
- **What a viewer may see is decided in one pure function**, `overviewFor` in
  `apps/schuzky/app/domain/votes.ts`. With votes hidden it gives anybody but the organiser no vote
  at all, and the page draws only what it returns. A test checks the HTML for it.
- **A non-voter's cell reads _bez hlasu_** (`unknown`) until #1358 puts the calendar estimate
  there, through `overviewCell`.
- **_Nejvíc Můžu_ marks nothing while no date has a single _Můžu_.** Otherwise every date of an
  unvoted meeting would be marked. The mark is a tint and the words _Nejvíc Můžu_ above the date
  in the column head, never the colour alone (design `doyv8hlr`).
- **Hidden votes can be turned on again only before the first vote.** The meeting store's
  `setVotesVisible` refuses it once any invitee has `voted_at`. `voted_at` stays when a removed
  date takes votes with it, so a vote sent while hidden is never shown later. #1356 wires the store
  to its form.
- **The organiser sees _Hlasuje se_** while voting, voted or not, as `13a`'s note says.
- **The tile's colour is a `tone` of `packages/ui`'s `RadioTile`.** The overview's cell is
  `VoteCell`, and `PendingSubmit` gained `isLockedUntilChange` for `13d`'s _Uložit změnu_.

## What follows

- #1352's guest votes through the same store call and the same form.
- #1353 reads the same `meetingStatusFor`.
- #1354 replaces the organiser's view of the overview with `14a`.
- #1358 changes `overviewCell` and adds the sentence under the overview.

## Turned down

- **Partial votes**: no screen draws one, and the meeting's state for the voter would need a
  wording nobody has decided.
- **Marking the leading date by colour alone**: the tint says nothing to a screen reader.
