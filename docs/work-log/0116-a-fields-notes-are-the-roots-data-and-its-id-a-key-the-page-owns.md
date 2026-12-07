# 0116. A field's notes are its root's data, and its id is a key the page owns

- Date: 2026-12-07
- Issues: #1241
- Later: 0117

## Context

Every form field in Publikace and Účty wrote its label, marks, control, hint and error by hand,
and paired `for`, `id`, `aria-describedby` and `aria-invalid` itself (review
`docs/review-2026-12-04-shared-components.md`, C-01). The issue sketched a compound in
`packages/ui/public/` with a `<FieldHint>` child and ids built from the field's `name`.

Two facts stood against the sketch. The control renders before a hint written after it, so on
the server it cannot name in `aria-describedby` a hint no part has announced yet. And `name`
repeats on one page: Nastavení's access form and the proofreaders dialog over it are both
`email`, every author card of a link page carries the same names, and the link pages focus a
refused field by the server's error key (`provider-name`, `author-2-email`), which was the
field's id.

## Outcome

`Field` takes `hint` and `error` as props, as `FieldGroup` does, writes the error line and then
the hint after its children, and hands the parts one context: the control's id, its description
(the error, the hint, then a `SharedHint` around the field) and its marks. The id is the
caller's optional `id`, a key the page already reaches the control by, and otherwise the
component's own `handle.id`. Both apps write the notes in one order, error then hint, as Účty's
`20e` draws it; whether a hint stays beside an error is the caller's data.

A hint shared by two fields without a legend is `SharedHint`, a `div` every `Field` inside names
in its description, not a `fieldset`. `PendingSubmit` marks a field it locks with `data-locked`,
which the control's own `css()` reads, instead of a design-system class.

## What follows

A field component is drawn from these parts; a new kind of control joins them and reads the same
context. The design system's `TextField` puts an error in place of the hint and its `FieldGroup`
puts the group's error after the choices, while Účty's `20e` and Publikace's fieldsets do
otherwise; that question goes to the design project, and its answer may change the order here.
The styles follow log 0115: each part owns its block of `components.css`
(`packages/ui/ds/README.md`).

## Turned down

- **`FieldHint` and `FieldGroupHint` as children** — the control could not name a hint it renders
  before.
- **Ids from `name`** — names repeat on one page, and the link pages' focus keys are not names.
- **A `fieldset` for Účty's two name fields** — they have no legend, and a fieldset without one
  names no group.
