# 0133. Schůzky reads the end of voting from the deadline and moves a meeting only through one table

- Date: 2026-12-11
- Issues: #1354

## Context

#1354 is the first issue that moves a meeting out of _Hlasuje se_, and #1355, #1356 and #1360 add
the remaining moves. Until now `apps/schuzky/app/data/meetings.server.ts` checked `!== 'voting'` by
hand before a write. The issue asked for one rule for every move, and for a decision: is
_Vyberte termín_ written when the deadline passes, or read from the deadline? The issue also
asked for _Připomenout_ at most once a day, and for an extension that reopens voting. Log 0132 had
the overview tag a meeting by its stored state, waiting for this decision.

## Outcome

- **Moves go through one table.** `MEETING_MOVES` in `apps/schuzky/app/domain/meeting-state.ts`
  says, for every state, which states it may move to. It matches the diagram in
  `apps/schuzky/docs/product.md` § Meeting states. `move()` in
  `apps/schuzky/app/data/meeting-moves.server.ts` is the only write of `state`. It is an `UPDATE`
  whose `WHERE` names the states the table lets into the new one. When no row changes, another
  request moved the meeting first.
- **_PickDate_ is read, not written.** A meeting stored as `voting` reads as `pick` from the day
  after its deadline, a Prague date. The domain does this with `stateOn`, and SQL with
  `effectiveState(today)`. Every store that writes a vote, a person or an e-mail reads the state
  this way first. A vote, a join
  through the open link, a pending vote's confirmation and a reminder after the deadline are all
  refused by the same guard. The tag on `/m/{key}` and on the overview follows the state as read.
  This changes the direction of log 0132.
- **Extending is a move from `pick` to `voting`.** It writes the new deadline in the same update.
  The new last day is today or later, and before the nearest proposed date still to come. When
  no such day exists, nothing is offered. No e-mail is sent.
- **_Připomenout_ goes once in 24 hours.** The window starts at the last reminder notice of the
  meeting, unless that whole reminder failed. A reminder with only some e-mails failed still
  starts it. The reminder counts in the organiser's 300 a day (log 0126), and it goes to everyone
  without a vote or to nobody. A guest gets a new personal link beside the invitation's, and
  neither link is revoked.

## What follows

- #1355, #1356 and #1360 add their moves through `move()`. A move the diagram lacks changes the
  table and the diagram together.
- #1360's job writes _Proběhlo_ and the automatic cancellation. It does not need to write `pick`.
  When the job reminds the organiser after the deadline, it reads the state the same way.
- The state is read in a module apart from `meetings.server.ts`, so the open link's store can
  import it without a cycle.
- The current state is described in
  [product.md § Meeting states](../../apps/schuzky/docs/product.md#meeting-states) and
  [architecture.md § Data model](../../apps/schuzky/docs/architecture.md#data-model).

## Turned down

- **A job that writes `pick` when the deadline passes.** Between the deadline and the job's run,
  the page would say _Hlasuje se_ but would refuse votes. Every write would still have to check the
  deadline. Účty's `requestStateOf` already reads its state this way.
- **Starting the window on any reminder.** A reminder that the mail line lost completely would
  have blocked the organiser for a day, and nobody would have received anything.
- **Sending part of a reminder under the cap.** The people left out could not be told apart from
  the ones reached.
- **Extending up to the nearest date, or while a date falls today.** Voting would run into the
  meeting it is choosing.
