# 0100. The design system follows the system's mode through light-dark(), not an attribute

- Date: 2026-11-30
- Issues: #1139
- Later: 0128

## Context

Publikace always rendered light, though the design draws a dark mode taken from the system
(`30a`–`30c`, no switch). The design system wrote its dark values as a second map under
`[data-theme="dark"]` in `tokens/semantic.css` and pinned `color-scheme: light` in
`tokens/colors.css`. Only a manual switch would set that attribute, and Publikace has none.
Publikace copies the design system's files byte for byte (`apps/publikace/app/ui/public/ds/`)
and has no stylesheet of its own. The web (`apps/web/app/styles/semantic-tokens.css`) and
Fakturace keep their own role maps, already built on `light-dark()`.

## Outcome

- **Every role of the design system is `light-dark(<light>, <dark>)`**, and `colors.css` sets
  `color-scheme: light dark` on `:root`. The `[data-theme="dark"]` block is gone and the hand-picked
  values are unchanged (design answer `n5hzy5fr`). Composite roles (focus rings, shadows, the
  signature gradients) carry `light-dark()` at each colour.
- **Publikace follows the system with no theme code**: it refreshes the copy and puts
  `<meta name="color-scheme" content="light dark">` in its head (`app/actions/document.tsx`).
  `app/assets.test.ts` checks that the asset server, compiling for the browser floor (log 0099),
  keeps `light-dark()` rather than lowering it into `--lightningcss-*` toggles.
- **A drawing that shows one mode** sets `color-scheme` on its frame with its own background and
  `color`. A drawing's own chrome pins `color-scheme: light`.

## What follows

- A consumer with a manual switch sets `color-scheme` on `<html>`, never the values.
- The roles stay unregistered custom properties. An `@property` with `syntax: '<color>'` would
  resolve `light-dark()` once and stop a frame from changing it.
- The web's and Fakturace's design canvases keep older copies of the design system with
  `data-theme` frames. When they refresh, those frames stop being dark and their chrome needs
  `color-scheme: light`.
- The design system's "Finish setting up" (its type's file format) stays undone. The format's
  generated `tokens.css` writes a further theme as `[data-theme="<id>"]`, which this entry
  removes, and it moves the paths the copies read (`styles.css`, `tokens/*.css`,
  `_ds_bundle.js`). Revisit it if the format learns `light-dark()`.

## Turned down

- **An inline script setting `data-theme="dark"` from `matchMedia`**: JS for what CSS
  expresses (css-before-js), a `change` listener, and an inline script before the stylesheet on
  every page.
- **A sheet in Publikace derived from the copy's dark block**, under
  `@media (prefers-color-scheme: dark)` or rewritten as `light-dark()`: a second map in the
  repository, a script and a drift test to keep it in step, where the design system can say it
  once.
- **Finishing the design system's setup first**: see What follows.
