# 0241. A panel that chooses or acts is a `<details>`, and one that edits is a `popover`

- Date: 2026-12-29
- Issues: #1989, a part of #1947

## Context

`packages/ui` had one panel that hangs under a button, the menu of `ActionMenu`: a `<details>` its
island places. Fakturace needs two more, the variants of a split button and the small panel that
edits an internal note, and had both as islands of its own. The browser has a `popover` of its own
now, but the browsers the apps support do not all have the CSS that ties one to its button.

## Outcome

- **A panel that chooses or acts is a `<details>` its island places**: `ActionMenu` and
  `SplitButton`. It stands at its button in every supported browser, and it is `<details>` that opens
  it before the script runs. Placing and closing it is one module, `public/anchored-panel.ts`.
- **A panel that edits is the browser's `popover`**: `Popover`. It holds a form, it is a sheet at the
  bottom edge of a phone, and the browser closes it on Escape and on a press elsewhere and returns
  the focus. CSS ties it to its button where it can. Elsewhere it stands in the middle of the window,
  which suits a small form and would not suit a menu.
- **The split button's panel changes a choice and does nothing by itself.** Its variants are radios of
  the form the left half sends, and CSS writes the checked one on the left half, so both work with no
  script.
- **The selection bar comes and goes by CSS** from the ticked boxes, and _Zrušit výběr_ is a reset of
  their form. What the bar counts and adds up is the app's.

## What follows

- Once every supported browser has anchor positioning, `anchored-panel.ts` has no reason left and
  both kinds can become a `popover`.
- A popover saves nothing by itself. An app whose panel never throws away what was written saves on
  every way out, from the panel's `toggle`.

## Turned down

- **`commandfor` for the popover's buttons**: the oldest supported browsers do not have it, and
  `popovertarget` does the same.
- **Measuring the popover's place by a script** as the menu does: it would add an island to a control
  that works without one, for a place that is only nicer.
