# 0245. All `css()` classes share one cascade layer, and a default stands in a layer under them

- Date: 2026-12-29

## Context

Until Remix 3.4 every `css()` class had a cascade layer of its own (`rmx.<class>`), so between two
classes on one element the one the page inserted later won whatever the selectors weighed. Entry
0115 and Fakturace's button tuples rest on that. Remix 3.5 puts every class into the one layer
`rmx`, a change its notes list among the patches. The heavier selector now wins, and only between
equal ones the later.

No typecheck or test saw it. The computed styles of the six Remix apps, each run on its fakes under
both versions and compared element by element at rest, hovered, focused, pressed and disabled, did:
Fakturace's red confirm turned violet when pressed, the headings of its number columns moved to the
left and the tint of an issued invoice's row went away under the pointer.

## Outcome

- Remix 3.5 is taken as it is, and our styles say what yields.
- **A default another block takes over stands in `@layer defaults` inside its own `css()`.** The
  nested layer orders under everything else in `rmx`, whatever the selectors weigh. Fakturace's four
  button tones stand there, and what a cell's or a row's own block takes over in its tables: the
  alignment of a heading, the padding of a cell in the two items tables, the row's tint under the
  pointer in the invoice list.
- `packages/ui` keeps one `css()` per element (0115), so nothing in it needs the layer.

## What follows

- The rule is in Publikace's `component-api` rule, § A package component styles itself.
- These are drawn since as they were always written, where the other block used to win:
  - the chosen row of the split button's menu in Fakturace has its tint;
  - the mark of a new tab in the panel's foot has no margin beside the gap;
  - a date marked _Odebrat_ on Schůzky's _Upravit schůzku_ is grey and medium, not only struck
    through;
  - the text of a record's `FileRow` starts at 200 px, so in a narrow card its button goes under it;
  - a `FileField` without scripting hides its _Vybrat soubor_ beside the browser's own chooser;
  - the facts about another name in Žádosti's accept dialog are at 14 px.
- A Remix upgrade is compared in the running apps, whatever its notes call a change. The crawl does
  not reach a refused form, a marked row or a page without scripting: those are read in the code, a
  descendant rule against the child's own `css()`.
- Entry 0115 turned `@layer` inside a `css()` down because it ordered nothing. It does now.

## Turned down

- **Staying on 3.4** — every later release would bring the same change.
- **Repeating `:hover` and `:active` in every block that overrides a tone** — each new override
  would have to know the tone's selectors.
- **`:where(&)` for the defaults** — it takes the class's weight off, and `:hover` and `th` still
  count.
