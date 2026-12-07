# 0117. A field's hint stays beside its error, and the error comes first

- Date: 2026-12-07
- Issues: #1241, PR #1324

## Context

Log 0116 left two things open. Whether a hint stays beside an error was each caller's data, and
three callers dropped it on an error: Publikace's group note, Nastavení's access and proofreaders
fields, and `SelectedField`. Where a group's error stands was left to the design project, since
the design system's `TextField` replaced the hint with the error and its `FieldGroup` put the
error after the choices, while Účty's `20e` and Publikace's fieldsets did otherwise.

The design project answered both canvases on 7 Dec 2026, in the notes of Publikace's `11d`,
`14f`, `20b` and `21a` and Účty's `10b`, `10h`, `20e` and `20k`.

## Outcome

A field draws its label, the control, the error with the design system's circle-alert icon, and
then the hint, which stays whether there is an error or not. Its description names the error, the
hint, then a `SharedHint`. A group draws its legend, its hint, its error and then its fields or
choices, so the error stands where focus on the group lands, however long the group is.
`FieldError` in `packages/ui/public/field-error/` draws the line for both. Every caller passes
its hint on an error too; none chooses.

Účty's request form comes back with focus on the first field in error, in the page's order
(`10h`). Nastavení's add row in Přístup lines _Přidat_ up with the input through a subgrid of the
field's lines, since the error and the hint now stand under it together.

## What follows

`packages/ui/AGENTS.md` states the rule and `packages/ui/ds/README.md` where it is ported. A
hint that reads wrong beside an error is a copy question (`/ask-copy`), not a reason to drop the
hint. The web still draws the error under the hint (#1323).

## Turned down

- **The error in place of the hint**, as the design system's `TextField` drew it: the hint often
  says what the error expects, and it vanished exactly when it was needed.
- **A group's error after its choices**: focusing a long group scrolls to its top, and the error
  stood out of sight.
