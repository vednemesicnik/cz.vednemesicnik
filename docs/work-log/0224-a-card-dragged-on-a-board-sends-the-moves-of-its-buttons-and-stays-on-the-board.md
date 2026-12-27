# 0224. A card dragged on a board sends the moves of its buttons and stays on the board

- Date: 2026-12-27
- Issues: #1849, #1898, #1899

## Context

Dragging is the main way to move a card of Úkoly (`12b`). The other two apps drag only within one
list (log 0214); a board has four columns, two of them ordered by people, dialogs in the way of two
moves, and a filter that hides cards. The architecture had a drag between the two ordered columns
carry the order of both, and every refused move lead to the task's page (log 0221).

## Outcome

- **A drop is the move the buttons make**, sent to the same address with `by=drag`, and for the two
  ordered columns with the place and the order seen. The server works out what each card may do in
  each column (`actions/card-drops.ts`, by `canMove()`) and the island only picks one, so it holds no
  rule of its own.
- **A drag carries the order of the column it lands in, alone.** What changed in the column it leaves
  does not decide where it lands, so a neighbour moved there is no reason to refuse it. The version of
  the task still is.
- **A refused drag stays on the board**, with the card back and an error toast. Whoever drags looks
  at the board, and what they need to see is the order as it is now. A result written in the dialog
  of _Hotovo_ still comes back on the task's page as text to copy.
- **The card is put there before the answer comes**, by moving its own list item between the
  columns. The runtime then finds it by its `data-rmx-key` in the column it was moved to; a failure or
  another page puts it back.
- **The island follows the pointer itself**, a mouse alone, and draws a copy of the card, instead of
  the browser's own drag and drop.

## What follows

A move added to `domain/task-moves.ts` is a drop only when `domain/drop-moves.ts` gives it a column.
A second app with a board would move the island into `packages/ui`, with the columns and the
sentences as its props; the look of a drag is there already (`public/board-marks.ts`). A finger that
should drag as well is a decision of the design, since it scrolls the columns now.

## Turned down

- **The browser's own drag and drop**: the browser draws the card and the cursor its own way, Esc
  and scrolling at an edge differ between browsers, and a drop is an event no other list of the apps
  uses.
- **The order of both columns in the form**: it refuses a move for a change that does not concern it.
- **The original hidden in its column and a copy in the new one until the answer**: two cards of one
  task to keep in step, needed only if the runtime could not take a moved list item.
