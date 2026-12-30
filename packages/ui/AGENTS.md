# AGENTS.md — @vednemesicnik/ui

The design system's copy and the generic components the Remix apps of the repository draw with.
A private workspace package, never deployed or tagged on its own: each app loads it from its
sources and serves what the browser may fetch through a mount of its own asset server. The
repository's guide is the root [AGENTS.md](../../AGENTS.md); Publikace, the first app on it, is
[apps/publikace/AGENTS.md](../../apps/publikace/AGENTS.md).

## What lives here

**What there is already is in [docs/components.md](docs/components.md)**, by what a screen needs.
Read the section that fits before drawing something new, and add a component or a module to it in
the change that adds it here.

- **`ds/`** — the design system's copy, byte for byte, pinned to a version: the reference the
  components are ported from. Its [README.md](ds/README.md) says which version, and that a
  refresh diffs the copy and ports each changed block into the component that owns it. oxfmt
  and oxlint leave it alone.
- **`public/`** is the whole of what the asset server hands a browser, and so every component
  and module that a browser can load: anything that imports nothing server-only lives here, an
  island or not (log 0118). `public/styles.css` is the one stylesheet every page links. An app's
  asset server allows `public/**`, `ds/fonts/**` and `ds/assets/**` of the package and denies its
  tests.
- **`prototype/`** — a page that tries a component out before any app draws it (`pnpm
  ui:prototype`, http://127.0.0.1:44900), with a small server of its own. No app mounts it. It
  shows what no app draws yet (a `DetailHeader` with facts and actions, `Selection`, `Metrics`, the
  named `RepeatedRows`, a dialog's third button) and
  `RollingNumber` (`public/rolling-number/`), a number whose digits roll to a new value.
  The design system has no `RollingNumber` yet, so an app that wants it asks the design first
  (`/ask-design`).
- **`tokens/`** — `generate.ts`, which writes `public/tokens.css` from `ds/tokens.json` and the
  composites of `ds/components/bundle.css`, each value that differs by theme as one
  `light-dark()` (`pnpm ui:tokens`), and its test, which fails while the file is behind the copy.
  It is never served.
- **The top holds only what a browser cannot load**, which is never served: the HTML shell
  (`document/`), the error page, whatever draws a form with the request's token (`csrf-field/`,
  `question-dialog/`, `form-dialog/`) and `render-in-request.ts`, which draws such a form in a test.
  `public-boundary.test.ts` holds both sides: a module under `public/`
  imports only from `public/`, the component runtime (`remix/component`) and the polyfill of the
  browser entry (`public/entry.ts`), and nothing at the top could be loaded by a browser.
- **`favicon/`** — the magazine's `favicon.svg` and `favicon.ico`, one copy for every app, which
  the server kit's `serveFavicons()` answers at each app's root. The folder holds nothing else,
  since all of it is served.
- **`manual/`** — `manual.css`, the stylesheet of every app's static manual at `/manual`, on the
  design system's tokens and fonts (`public/tokens.css`). The asset server's fingerprinted
  addresses cannot be written into a static page, so the server kit's `serveManual()` answers it,
  `public/tokens.css` and the two fonts under `/manual/ui/` in this package's layout, and nothing
  else of the package. With `favicon/`, the only folders outside `ds/` and `public/` that a
  browser fetches.
- **`lint/`** — `plugin.ts`, the oxlint plugin every Remix app's `.oxlintrc.json` and the
  package's own load through `jsPlugins`: `vdm/no-design-system-class` fails on a `vdm-*` class
  written anywhere but `vdm-sr-only` (Component API, § A design-system component is drawn through
  the package's component). Its own file and test are exempt, since they name classes to test
  the rule. It is never served. Its `vdm/no-inline-svg` fails on an `<svg>` in JSX: only
  `public/icon-*/` and `public/vdm-logo/` draw one.

## Writing a component

**A module belongs here** when it writes a design-system component's markup and imports nothing
from an app's domain, routes, middleware or auth. A component that knows one app stays in that
app's `app/ui/`. An app imports by file, `@vednemesicnik/ui/public/callout/component.tsx`.

**An app never writes a design-system component's `vdm-*` classes by hand**: it draws the
component from here, and one that is missing is added here first (Component API, § A
design-system component is drawn through the package's component). Neither does the package:
`vdm/no-design-system-class` (`lint/plugin.ts`) fails on a `vdm-*` class in either.

**A component styles itself with `css()`**, one per element, its variants and flags as data
attributes read by selectors in that one style, and writes no `vdm-*` class (Component API, § A
package component styles itself). A custom property a component animates is registered by an
`@property` key in that component's own `css()`, its descriptors written as strings
(`inherits: 'false'`), since `css()` leaves a boolean out.

**Every icon the apps draw is a component of its own**, `public/icon-<lucide name>/`
(`IconCircleAlert` in `public/icon-circle-alert/`), so the `icon-*` folders are the list of icons
in use. Each writes its whole `<svg>`: the `viewBox`, the 2 px round stroke in `currentColor`,
`aria-hidden` and `focusable="false"`, which `IconProps` (`public/icon-props.ts`) keeps out of a
caller's reach, and `size` (16 unless given, or `1em`). **A new icon is a new folder**, with
Lucide's shapes, in the change that first draws it, and never an `<svg>` in place; a caller's
`mix` carries only what belongs to its place, such as a tone's ink or a box one line high (log
0123).

**An island adds a listener to `handle.frame` only where `typeof window !== 'undefined'`**: on the
server every island of a page shares one frame, and Node warns of a leak from the eleventh on
(`public/frame-listeners.test.tsx`).

**A form sent from a dialog names where its result shows** with `returnMark()`
(`public/page-change-failures.ts`), which `PendingSubmit`'s `cancel` does by itself, and a page a
dialog stands over has an `<h1>` in its `<main>`, where the focus may return.

**The error never replaces the hint**, as the design system decided on 7 Dec 2026: a field draws
its label, the control, the error and then the hint, which a caller passes whether there is an
error or not; a group draws its legend, its hint, its error and then its fields or choices, so the
error stands where focus on the group lands, however long the group is.

**A field's hint and error are props of `Field`**, since its control names them before they render,
and its id is the component's own unless the page reaches the control by a key of its own. Two
inputs that a message can appear above take such an `id` each: it is the field's `data-rmx-key`
too, without which the runtime, updating the page in place, leaves what was typed in one to the
other.

## Commands

Here in `packages/ui`, or from the root as `pnpm ui:<name>`:

```sh
pnpm typecheck        # tsc --noEmit
pnpm test             # remix test --type server
pnpm tokens           # public/tokens.css from ds/tokens.json (tokens/generate.ts)
pnpm prototype        # the page that tries a component out (prototype/)
pnpm lint             # oxlint
pnpm format           # oxfmt --write
pnpm format:check
```

`remix.json`'s `test.exclude` names `node_modules/**` because it replaces the runner's default
rather than extending it.

CI runs them as `ui-*` (`.github/workflows/ui.yml`) on every PR that touches the package, and
the apps that use it run their own typecheck and suite on the same change: a component's markup
is checked by the pages that draw it.

## Rules

Publikace's rules bind this package too; read the one that applies before acting:

- **Comments** — `apps/publikace/.agents/rules/comments/RULE.md`.
- **One Topic per File** — `apps/publikace/.agents/rules/one-topic-per-file/RULE.md`.
- **Component Files** — `apps/publikace/.agents/rules/component-files/RULE.md`.
- **Component API** — `apps/publikace/.agents/rules/component-api/RULE.md`.
- **Layout Mechanism** — `apps/publikace/.agents/rules/layout/RULE.md`.
- **No Layout Shift** — `apps/publikace/.agents/rules/no-layout-shift/RULE.md`.
- **CSS Before JS** — `apps/publikace/.agents/rules/css-before-js/RULE.md`.
- **Test Mocks** — `apps/publikace/.agents/rules/test-mocks/RULE.md`.

**One `remix`.** `remix` is a peer dependency at the apps' version, so the islands hydrate on the
app's component runtime and `CsrfField` reads the app's request context. It is a dependency at
the same version too, because the image installs with `--prod`, which links no peer of a
workspace package: without it the package's imports of `remix` find nothing in production. A
test at the root (`server/shared-dependency-versions.test.ts`) holds the version, and that
every app and both packages resolve to one copy.
