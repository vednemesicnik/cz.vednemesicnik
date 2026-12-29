# 0234. The state stands beside a record's title, and the toast at the content's start edge

- Date: 2026-12-29
- Issues: #1949, part of #1602

## Context

How something is saved and confirmed was written down for the web alone, where a message is said for
Fakturace alone, and which actions of a row are visible nowhere. The drawings and the code of all
seven apps were compared before anything was settled. Two things differed with no reason written
down: Žádosti and Úkoly put a record's state at the end of the title's row, the web, Publikace,
Fakturace and Schůzky beside the title; and the toast stood in the middle of the window in the web's
administration, in the window's corner in Fakturace and at the content's start edge elsewhere.

## Outcome

- **The design system holds the rules for every app**: how a thing is saved and confirmed, where a
  result or an error is said, what happens to typed text when somebody leaves a form, and which
  actions of a row and of a record are visible. An app's canvas keeps only what is its own.
- **A record's state stands beside its title**, and under it when the title is long. The state
  belongs to the name, and the row's end to the actions, as in a list's header.
- **The toast stands at the bottom, at the content's start edge**, where the title and the text
  begin.
- **„…“ means that the press opens a dialog and nothing has happened yet.** It follows the action,
  not the menu: an action that can stand under „⋯“ has the same label as a visible button. A link to
  a page, a dialog's own button and a button that never stands under „⋯“ (_Hotovo_ of a task,
  _Odebrat_ in Settings) have none, and an action that asks only sometimes has it only when it will.
- **A row has at most one visible action, a record a main one and one beside it.** The steps of a task in Úkoly
  are the exception, since moving the task is what its page is for.
- **A public form keeps nothing in the browser**, since people fill it in on a school's computer.
  The membership form's signed cookie stays the one exception.

## What follows

- The rules are in the design system's `guidelines/ukladani-a-potvrzeni.md`, and the header's
  measures in its `components/DetailHeader/`.
- The labels in Schůzky and Úkoly follow at once. Moving a header or a toast is each app's own
  change: the header in Žádosti with the shared component (#1972), in Úkoly (#1973), in Publikace
  and Schůzky (#1974); the toast in the web's administration (#1116); both in Fakturace with its
  redraw (#1946, #1954).
- Until its administration moves to Remix (#1608), the web keeps its own timing of the toast.

## Turned down

- **The state at the end of the title's row**, which the design system had: on a wide window it is far
  from the name it speaks about, and it takes the place where four apps have their actions.
- **The toast in the middle of the window**: only the web had it there, and nobody had
  written down why.
- **Each app its own place, with its reason**: no app had a reason.
- **„…“ only in menus**: the same action would have two labels, by where it stands.
