# 0220. A board is filtered by links and a form, and names only its own people

- Date: 2026-12-27
- Issues: #1847, #1877

## Context

Úkoly's board is narrowed to somebody's tasks by `?solver=`. The architecture counted on an island
of the app that redraws the board without a load. Two facts turned up in the build:

- the shared runtime (`packages/ui/public/entry.ts`) already changes the page in place for any link
  and `GET` form, so such an island would do a second time what every page does;
- an address holds people's IDs, and a chosen person whose last task is gone has to stay in the
  pick (`11c`), so the board has to find a name for an ID that none of its cards shows.

The row of the filter also wrapped onto more lines on a phone, in every app that has one.

## Outcome

- **The filter is links and one `GET` form** and works without script. The app has no island for it.
- **`StateFilter` of `packages/ui` is one line at every width**, whose row scrolls sideways, in
  Publikace and Žádosti too. It is an island for what CSS cannot tell: whether the row goes on and
  on which side, and the chosen item brought into sight. The pick of several values (`StateFilterPick`)
  is its last item and hangs from its frame, since a panel inside what scrolls would be cut.
- **Choosing in the filter keeps the focus and the window where they are**, in every app.
- **A name comes only from the board's own tasks and their history** (`peopleOfBoard()`). Any other
  ID is skipped as if nobody had it, so an ID known from another board tells no name here.

## What follows

- Once a task is deleted with its history (#1851, #1852), whoever only it named is unknown to the
  filter again.
- Another list that needs a pick of several values gives `StateFilter` a `pick`.
- What stands around a `StateFilter` has to be able to shrink (`min-width: 0`), or the page grows
  instead of the row scrolling.

## Turned down

- **An island that filters the cards in the browser**: the page would behave in two ways, and the
  cards would change under the open pick before everybody is ticked.
- **The members of the group as the choices**: the app never lists a group's members
  (`apps/ukoly/docs/security.md`).
- **Skipping a chosen person without a task**: the filter would jump back to everybody's tasks when
  somebody finishes their last one.
