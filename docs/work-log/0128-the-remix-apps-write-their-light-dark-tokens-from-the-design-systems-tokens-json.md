# 0128. The Remix apps write their light-dark() tokens from the design system's `tokens.json`

- Date: 2026-12-11
- Issues: #1199

## Context

The design system's artifact was cleaned up into its type's format on 11 Dec 2026. Every value
is now an entry of `project/tokens.json`, a value that differs by theme as `{"light", "dark"}`,
and the type generates `tokens.css` from it with a `[data-theme="dark"]` block. The components'
classes and the composites built from tokens (the type scale, the signature gradients, the
headline sizes, the paddings from 768 px) are `components/bundle.css`. The old `tokens/*.css`,
written with `light-dark()` (log 0100), stayed in the artifact only as copies for this
repository.

Log 0100 turned down a sheet in the repository derived from the design system's dark values, as
a second map with a script and a drift test, and left the format undone because its generated
`tokens.css` themes with an attribute.

## Outcome

**`packages/ui/tokens/generate.ts` writes `packages/ui/public/tokens.css`** from the copy's
`ds/tokens.json` and the composites at the head of `ds/components/bundle.css`: a value that
differs by theme is one `light-dark(<light>, <dark>)`, an alias `var()`, a shadow
`light-dark()` at each colour, with `color-scheme: light dark` on `:root`. `public/styles.css`
imports it, and the pages follow the system's mode with no script, as before. `pnpm ui:tokens`
runs it; `tokens/generate.test.ts` fails while the file is behind the copy.

The copy in `packages/ui/ds/` is `tokens.json`, `components/bundle.css`, `fonts/*.woff2` and
`assets/og-share.jpg`, byte for byte. The asset server serves `ds/fonts/**` and `ds/assets/**`
of it; `tokens.json` and `bundle.css` are references, never served. On the day of the switch
all 288 values of the old `tokens/*.css` resolved to the same light and dark values in the
generated file.

## What follows

- Log 0100's outcome stands: the pages follow the system's mode through `light-dark()`, not an
  attribute. Only where the values are written changed.
- `tokens.json` is the one source; the generated file is a derivation of it, not a second map,
  and the test holds it in step. A refresh copies the files and runs `pnpm ui:tokens` in the
  same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)).
- The generator finds the composites between the `/* Composites` comment and the components'
  banner of `bundle.css` and throws if either moves.
- The canvases keep their copies of the design system in the old layout (`_ds_bundle.js`,
  `tokens/*.css` with `light-dark()`) until one is refreshed; the `ux-designer` agent splices a
  change into both forms.
- Revisit if the type learns `light-dark()` in its generated `tokens.css`: the apps could then
  link a copy of it.

## Turned down

- **Linking the type's generated `tokens.css`** — it themes with `[data-theme]`, which only a
  switch or a script would set (log 0100).
- **Keeping the old `tokens/*.css` as the apps' source** — two sources of every value, with
  edits on the design system's page never reaching the apps.
