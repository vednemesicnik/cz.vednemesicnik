# 0219. A form Úkoly refuses gives back what was written

- Date: 2026-12-26
- Issues: #1846, #1862, #1863

## Context

A task's description may be 4 000 characters long, and a form of it is refused for reasons its author
cannot see: somebody else changed the task, the board was closed, the membership service does not
answer. Portál redirects such an edit to the list and drops what was typed, which costs little for a
link's name. Two things the build ran into made the text easy to lose without a word:

- the shared browser runtime (`packages/ui/public/resolve-page.ts`) never draws an answer of 5xx and
  keeps the old page, so a form handed back with 503 was not seen;
- it updates a page in place, so a field somebody had typed in kept that text under the newer version
  the server drew beside it, and the next save would have overwritten the other person's change.

## Outcome

- **Every refusal of a task's form draws what was written**: in the fields where it can be sent again,
  as text to copy where it cannot (`UnsavedText`).
- **A refused form answers 400 or 409, never 5xx**, also when the reason is a service that is down.
- **An edit's form is keyed by the version it holds** (`data-rmx-key`), so a newer version is a new form.
- **While the membership cannot be checked, _Zkusit znovu_ sends the form again**; the page names no
  board, since the person is not known to be allowed it.
- **A new task sent twice is told by the form's one-time key and by what was written.** Schůzky and
  Publikace go by the key alone, which drops a form reached with Back, written over and sent.
- **A counter without `maxlength`** (`CharacterCount` in `packages/ui`): the browser would cut a pasted
  text without a word, so the text may run over and the save refuses it.

## What follows

- The actions of #1848 refuse a stale version on the task's own page with the same callout
  (`ChangedMeanwhile`), without a text to copy.
- A form that comes back with newer values over ones the person typed needs a key of its own in any
  Remix app.
- `DetailLayout` of `packages/ui` is the two columns of a detail page, the facts first in the markup
  so a phone has them on top.

## Turned down

- **Both versions side by side to merge**: edits meet rarely and the texts are short; the drawing
  (`15c`) turned it down too.
- **Saving the draft on the server**, as Žádosti does for an application (log 0208): a task is written
  in a minute.
