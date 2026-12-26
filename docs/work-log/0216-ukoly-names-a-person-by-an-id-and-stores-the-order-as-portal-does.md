# 0216. Úkoly names a person by an ID, and stores the order of its tasks as Portál does

- Date: 2026-12-26
- Issues: #1843

## Context

Úkoly's data model was drafted on 1 Dec 2026, before Portál and Schůzky were released. It keyed a
person by their address, so the filter by solver would have put addresses into a URL and the request
log. It ordered tasks by a fractional rank, which no other app uses. A fresh reading that tried to
refute the new model found five transitions that would lose something or leave a wrong state.

## Outcome

- **A person is a row with an ID**, as in Žádosti (`people`). Solvers, events, authors and every form
  and address name the ID; only `sessions` and `administrators` name the e-mail.
- **The order is a plain `position`**, as Portál's links have it, in the backlog and _K řešení_ only. A
  move carries the order the person saw and is refused when it changed (log 0162).
- **Ordering is no change of the task**: it raises no `version` and leaves no line in the history.
- **What an act clears lives on in its event**: the result of a task reopened later, the reason of one
  restored later, and who lost the task by it.
- **Taking on and letting go carry no `version`**, since two people may take a task at once; the
  transaction refuses them when the task's state no longer allows them.

## What follows

- A board whose group cannot be checked is left out of Portál's cards, never counted as 0: the contract
  cannot say "don't know", and anything but a 2xx pauses the source for everybody.
- `moveOf()` of `packages/server-kit/order.server.ts` refuses an empty list, which a move into an empty
  column sends; the issue that builds the ordering (#1849) extends it.
- The model is in [Úkoly's architecture](../../apps/ukoly/docs/architecture.md) § Data model.

## Turned down

- **A fractional rank**: one row written for a move instead of tens, which a column of tens of tasks
  does not need, for a second way of ordering beside Portál's.
- **A line in the history for every ordering**: one session of ordering would bury what happened to a
  task under moves that say nothing about it.
