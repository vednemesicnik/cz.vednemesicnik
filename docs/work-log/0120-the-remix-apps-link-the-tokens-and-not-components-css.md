# 0120. The Remix apps link the tokens, not `components.css`

- Date: 2026-12-08
- Issues: #1279, #1274

## Context

Every `packages/ui` component styles itself with `css()` (log 0115), and no source in the Remix
apps or the package writes a `vdm-*` class but `vdm-sr-only`, which `vdm/no-design-system-class`
holds (log 0119). Yet every page still linked `packages/ui/ds/styles.css`, which imports the
1,625 lines of `components.css` with the tokens. Read selector by selector, `components.css` styles
two things outside a component's class: `.vdm-sr-only` and, in forced colours, `:focus-visible`,
the keyboard ring Windows high contrast would otherwise lose. It has no reset and no rule on
`html`, `body` or a bare element.

## Outcome

**Each page links `packages/ui/public/styles.css`**, which imports the six token files of `ds/` in
the order of `ds/styles.css` and carries those two rules, copied as they are and unlayered.
`ds/styles.css` and `ds/components.css` are neither linked nor served: the asset server allows
only `ds/tokens/**` and `ds/assets/**` of the copy. `ds/` is the byte-for-byte reference the
components are ported from, and the tokens, fonts and share image are the only part of it a
browser loads.

- `vdm-sr-only` stays a class, the lint rule's one exception, now styled by the package's own
  stylesheet.
- Both rules are unlayered, as in the design system: a utility and an accessibility override must
  win over every component's `css()` in the layer `rmx`.

## What follows

- A refresh that adds a token file to `ds/styles.css` adds its import to `public/styles.css`, and
  a change to either rule is ported there ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)).
- Global CSS of our own that must lose to the components (a reset, base typography) would still go
  into `@layer base, rmx;`, as epic #1274 says. Today there is none.

## Turned down

- **The two rules in `@layer base`** — a `css()` on the same element would then beat the utility,
  and the focus ring would rest on `!important` alone; unlayered, the cascade is what it was.
- **A `vdm-sr-only` component** — twenty-odd plain `<span>`s and a `<p>`, none with a `mix`, would
  change for no gain in look or check.
