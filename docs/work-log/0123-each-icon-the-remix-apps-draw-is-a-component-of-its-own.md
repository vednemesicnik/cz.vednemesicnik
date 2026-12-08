# 0123. Each icon the Remix apps draw is a component of its own

- Date: 2026-12-08
- Issues: #1318

## Context

Every icon the Remix apps showed was an inline Lucide `<svg>` written where it stood: nine of them
in eight components of `packages/ui` and Publikace, `circle-alert` three times and `check` twice,
each repeating `viewBox`, stroke and caps, and `focusable="false"` on only some. The design system
names more Lucide icons than the apps draw (`calendar` in `.vdm-votecell`, the order mode's
arrows), so the copies would have grown with every screen that needs one.

## Outcome

**One component per icon**, in `packages/ui/public/icon-<lucide name>/` (`IconCircleAlert` in
`icon-circle-alert/`), so the `icon-*` folders are the list of icons in use and each icon is
drawn once. Each component writes its whole `<svg>`, the shared attributes included (`viewBox`,
the 2 px round stroke in `currentColor`, `aria-hidden="true"`, `focusable="false"`): they repeat
from one icon to the next, which is accepted. `IconProps` (`public/icon-props.ts`) is the one
thing they share, and it keeps those attributes out of a caller's reach.

**Size is a prop** (`size`, 16 unless given, or `'1em'`), written as `width` and `height`, as
`VdmLogo` takes its size. A caller's `mix` carries only what belongs to the place: a tone's ink, a
box one line high (`1lh`), a margin. A box set there wins over `size`, since CSS outranks the
attributes.

**`vdm/no-inline-svg`** in the package's oxlint plugin fails on an `<svg>` in JSX, in every Remix
app and in the package; the package's config turns it off for `public/icon-*/component.tsx` and
`public/vdm-logo/component.tsx`, the magazine's mark.

## What follows

A new icon is a new `icon-*` folder with Lucide's shapes, in the change that first draws it; an
icon the design system names but no app draws yet gets none. A change of the stroke for every
icon touches every folder. [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md) § What lives here
describes it.

## Turned down

- **One `Icon` with a `name`**, the shapes in a record keyed by Lucide name, which wrote the shared
  attributes once and was the first shape of #1318's PR: a component that switches what it draws
  by a string is a pattern the codebase does not want, so each icon is a component even though the
  attributes repeat.
- **Size through the caller's `mix`**, as the issue first put it: the Component API keeps a
  component's own box out of `mix`, and an `<svg>` with no `width` and `height` takes the
  browser's default size wherever a caller forgets one.
- **The CSS mask icon engine** (`--icon-*` custom properties drawn by a pseudo-element, which
  `modern-web-guidance`'s icons guide leads with): it needs container style queries, Baseline only
  since May 2026, `forced-color-adjust` care and a new box at every site, where an inline `<svg>`
  in `currentColor` already follows forced colours and kept every look as it was.
