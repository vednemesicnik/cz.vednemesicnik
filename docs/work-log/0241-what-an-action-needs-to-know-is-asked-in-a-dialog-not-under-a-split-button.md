# 0241. What an action needs to know is asked in a dialog, not under a split button

- Date: 2026-12-29
- Issues: #1989, a part of #1947

## Context

In November 2026 the design system took over four controls that Fakturace had: a split button, a
popover, a selection bar and metrics. They were drawn before the rules the Remix apps share (#1949),
and #1989 was to build all four in `packages/ui`.

Two of them answer a question the other apps had answered another way. The web's administration had
a split button, _Zveřejnit_ and _Zveřejnit zpětně_, and dropped it for _Publikovat…_ with the choice
in its dialog (#592, #841). No other Remix app has one. Fakturace's popover edits an internal note, and the
Remix apps edit a small thing in a `FormDialog`.

## Outcome

- **An action with a choice is one button that opens a dialog.** The dialog holds the choice, with the
  usual answer already chosen, and its main button does the act. The split button is not built.
- **A small thing is edited in a `FormDialog`**, from a record's page and from a row's `⋯` alike. The
  popover is not built.
- **The selection bar and the metrics are in `packages/ui`.** The web's lists have a selection bar for
  the same need, and a metric is text with a figure and no control.

## What follows

- Fakturace's canvas and the design system lose both controls, and #1954 builds its screens without
  them. Issuing an invoice costs one more click, and gains a question before a number that cannot be
  given back.
- A control the design system took from one app is not approved by that. Before it is built, look at
  how the other apps meet the same need.

## Turned down

- **Keeping the split button for issuing alone.** It saves a click on the usual way, at the price of a
  control people would meet on one screen of one app, and of an act without a question.
- **Keeping the popover for the note.** It leaves the list in sight, but it needs a second way to open,
  place and close a panel beside `ActionMenu` and the dialog, for one field.
