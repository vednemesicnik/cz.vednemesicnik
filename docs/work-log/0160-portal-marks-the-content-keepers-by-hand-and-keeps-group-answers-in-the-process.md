# 0160. Portál marks the section that keeps the content by hand, and keeps the group answers in the process

- Date: 2026-12-17
- Issues: #1500

## Context

Portál's sections each belong to a Google group, and exactly one of them carries `keeps_content`:
its members are the members of the association who change the guides and the links (product
decision 8, `apps/portal/docs/architecture.md` § What it keeps). #1498 settled the column and its
partial unique index and left open how an administrator sets it (`03a`, row 12). Decision 19 had
settled that the groups are asked again every 10 minutes, without saying where the answers are
kept, and the canvas drew a banner for a group the membership script does not know.

## Outcome

- **The mark is set by a checkbox in the section's dialog** (`20b`), which moves it from the
  section that had it in the same transaction. Nothing marks a section by itself; while none is
  marked, Settings warns that nobody can change a guide or a link (`20c`). The marked section
  has no _Odebrat_, and its dialog shows the mark checked and disabled. Product decision 20.
- **An unknown group is refused at save**, with the kit's sentence, as Schůzky refuses it; a group
  the script stops knowing later is flagged on its row in Settings.
- **The group answers are kept in the process** (`app/auth/group-answers.server.ts`), keyed by
  the lower-cased address and group, with one question in flight per key: _member_ and
  _not-member_ 10 minutes, _unavailable_ and _unknown-group_ 1 minute. _Zkusit znovu_ drops an
  unsettled answer only when it is at least 10 seconds old. Every section's group is asked in
  parallel; the sections that answered _member_ show even when another could not be checked
  (`10c` beside them). The sign-in starts the asking and does not wait for it.

## What follows

#1501 and #1502 decide who may change a section's links and guides with `canKeep()` in
`app/domain/membership.ts`: the section's group and the marked one, or the marked one alone for
what is for everybody. A restart forgets every answer, which costs one round of questions. A
second machine would need the answers in the database.

## Turned down

- **Marking the first section added.** It may be the editors-in-chief's group, which would then
  keep every guide and link without anybody deciding it.
- **A control of its own in Settings for the mark.** One more place for one bit that belongs to a
  section.
- **The canvas's banner after saving an unknown group** ("zatím ji nikdo neuvidí"). A section that
  opens to nobody is a mistake to stop at the save, not one to report after it.
- **Keeping the answers in the database.** One machine and one process; the table would hold
  addresses for nothing a restart cannot rebuild.
