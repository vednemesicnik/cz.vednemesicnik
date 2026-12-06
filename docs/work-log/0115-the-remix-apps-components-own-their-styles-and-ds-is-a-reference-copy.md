# 0115. The Remix apps' components own their styles, and `ds/` is a reference copy

- Date: 2026-12-06
- Issues: #1274, #1275, #1242

## Context

The Remix apps' components wrote the design system's `vdm-*` markup and left its look to one
global stylesheet, `packages/ui/ds/components.css` (log 0101): to see how a component looks,
one left it and searched 1,400 lines. Remix's `css()` puts every class into a cascade layer of
its own, `rmx.<class>`, with no option for another layer, and two `css()` classes on one element
rank by which the page inserted first, not by their order in `mix` (Remix's component README,
§ Combining Styles). An unlayered `vdm-*` rule beats any of them. `Button` (#1242) was the
first component ported; `StatusTag` (#1275) was the pilot whose conventions the rest of epic
#1274 follows. It showed that the design system also styles a component from its containers
(`.vdm-detail-header > .vdm-status`, `.vdm-queue-item__head > .vdm-status`), which a component
that drops its class would lose.

## Outcome

**Each `packages/ui` component carries its block of `components.css` in its own `css()`, and
`packages/ui/ds/` is the reference it is ported from.** A refresh still copies the whole system
byte for byte; its diff of `components.css` is the list of blocks to port by hand, each into the
component that owns it, in the same PR. #1279 stops serving `components.css` once nothing writes
a `vdm-*` class.

- One `css()` per element; a part on its own element has its own, reading the custom properties
  the root's tone sets.
- A variant or a flag is a data attribute read by a selector in the one style, never a second
  class.
- A component sets no outer layout of its own; the caller's `mix` places it and sets only what
  the style leaves alone.
- What an unported container sets on the component stays in the component's style as a selector
  on the container's class (`'.vdm-detail-header > &'`, nested under the container's
  `@container` query where it has one), and leaves when the container is ported.
- A ported component writes no `vdm-*` class.

## What follows

- #1276, #1277 and #1278 port the rest of the package by these rules, and every new component
  is written with its own `css()` from the start.
- A container that gets a component of its own takes over the selectors its ported children
  carry for it, as the queue card (#1250) will take `StatusTag`'s.
- Revisit if Remix's `css()` gains a way to choose its layer, which would let global layers order
  component styles again.

The rules are in Component API, § A package component styles itself
(`apps/publikace/.agents/rules/component-api/RULE.md`), and the refresh in
[packages/ui/ds/README.md](../../packages/ui/ds/README.md).

## Turned down

- **Keeping `components.css` as the one source of the look** — one copy to refresh, but nothing
  in a component says which rules apply to it, and a change to one component means searching the
  whole file.
- **The web's layers (`base, component, variant, layout, route`)** — `css()` cannot be put into
  a layer of our own, and a `@layer` written inside a `css()` nests under its class and orders
  nothing across components.
- **A second `css()` per variant** — it would win or lose by insertion order.
- **Moving the container rules to the callers' `mix`, with a custom property for the end
  alignment** — the alignment is the component's inside, which a caller's `css()` cannot set
  without ranking against the component's own, and the custom property would be an API that no
  container needs while the containers are still design-system classes. Worth weighing again when
  a ported container has to align a ported component's inside.
