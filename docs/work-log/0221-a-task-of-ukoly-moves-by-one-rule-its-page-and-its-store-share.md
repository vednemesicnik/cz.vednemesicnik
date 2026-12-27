# 0221. A task of Úkoly moves by one rule its page and its store share

- Date: 2026-12-27
- Issues: #1848, #1882
- Later: 0224

## Context

A task has five states and eleven moves, each open to a solver, to somebody who is not one or to any
member. The page has to offer exactly what the server allows, the card on the board and the dragging
(#1884, #1849) offer the same again, and two people may act on one task at once. The drawing of a
refused move (`13g`) shows only a note, but a finish and a cancellation carry up to 1 000 characters
their author has just written.

## Outcome

- **Who may do what is one table**, `domain/task-moves.ts`: the page draws its buttons by
  `canMove()` and the store asks the same inside its transaction (`data/task-moves.server.ts`), so a
  button and its refusal cannot disagree.
- **The same step sent twice is no refusal.** The transaction answers as if it had just made it when
  the version is one higher than the form's, and the last event is that step by that person with that
  text. A double click is told what it did, not that somebody was first.
- **_K řešení_ counts from the last return.** Stopping, reopening and losing the last solver stamp
  `ready_at` anew; the history keeps the first time.
- **A refused move leads to the task's page**, with a mark in the session that the page reads once.
  **A refused result or reason comes back as text to copy**, so there the page is the answer itself,
  with 409.
- **The toast's _Obnovit_ carries the version in its address** (`?version=`), since the kit's toast
  holds an address and no fields. So every move but taking on and letting go carries one.
- **The seed moves its tasks through the store**, at given times, so the fake app and the tests stand
  on states the app can reach.

## What follows

- A new way to move a task (the card, a drag) goes through `TaskStore.move()` and offers by
  `canMove()`.
- `ActionMenuGroup` in `packages/ui` keeps the menu of a page's actions on a phone's screen without
  script: it starts at the edge of the button before `⋯`, whichever row the two wrap to.
- `CountedTextarea` in `packages/ui` is a limited text in a form the server draws; deleting a task
  (#1851) asks for its reason with it.
- _Zrušit úkol_ is not red, unlike Schůzky's _Zrušit schůzku_: a cancelled task can be restored.

## Turned down

- **A version on taking on and letting go**: two people taking one task at once are both right.
- **Reading the time of _K řešení_ from the history**: every reader of the column would have to know
  which kinds of event bring a task there.
- **An error toast for a refused move**, as Portál has for a link: the drawing says who was first and
  when, which is more than one line, and the page has to be read again anyway.
