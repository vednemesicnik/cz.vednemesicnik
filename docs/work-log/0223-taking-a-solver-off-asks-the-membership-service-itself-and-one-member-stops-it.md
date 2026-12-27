# 0223. Taking a solver off asks the membership service itself, and one member stops it

- Date: 2026-12-27
- Issues: #1848, #1883

## Context

A solver lets a task go only by their own act, which the board's page offers to members alone, so one
who has left its group would hold the task for good. Any member can take them off (`14c`), but only once they have
left. Úkoly asks the membership service through the server kit's kept answers
(`group-answers.server.ts`): ten minutes old at most, and an old answer stands while the service does
not answer, `renew` included. That is right for reading a board and wrong here, where a "no" from
before takes a task from somebody.

## Outcome

- **The removal asks the service itself**, past the kept answers, about everybody chosen at once and
  before the transaction (`actions/tasks/remove-solvers.tsx`).
- **Everybody or nobody.** One of the chosen who is still in the group, or one the service does not
  answer about, stops the whole removal (`domain/solver-removal.ts`). That it does not know is said
  first, since the names of the members would not be all of them.
- **Several are chosen at once by checkboxes**, since several leave a group at once, after a handover.
  The choice stays as it was sent, and the app unchecks nobody by itself.
- **Only the task's own solvers can be asked about**, by the IDs of their rows and on the version the
  person saw, so the dialog tells nobody whether any other address is in a group.

## What follows

- Whatever takes something from a person because they left a group asks `checkMembership` itself. What
  only opens or closes a page goes by the kept answers.
- The answer is not written back to the kept ones: a person taken off may read the board for up to
  ten more minutes, as anybody who leaves a group does.

## Turned down

- **A button beside each solver**: it would invite people to take off those who are still members, and
  every such press would be refused.
- **Taking off those who have left and leaving the rest**: the person would have to check on the task
  who is gone, and a removal is not theirs to change afterwards.
- **Marking in the dialog who has left**: it would ask the service about every solver each time the
  dialog opens, and the answer could change before the form is sent.
