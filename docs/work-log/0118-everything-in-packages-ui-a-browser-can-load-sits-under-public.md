# 0118. Everything in `packages/ui` a browser can load sits under `public/`

- Date: 2026-12-08
- Issues: #1248

## Context

Log 0101 put the islands and what they import under `packages/ui/public/`, and every other
component at the package's top. Each app's asset server allows only `public/**` and `ds/**` of the
package (`packages/server-kit/assets.server.ts`), so a component at the top was out of an
island's reach even when it imported nothing server-only. Islands copied what they could not
load: Publikace's `author-cards` wrote `StatusTag`'s `vdm-status` markup by hand, with a comment
saying why, and the review of 4 Dec 2026 listed it as finding C-09
(`docs/review-2026-12-04-shared-components.md`). Of the package's 46 folders at the top, only six
imported anything a browser cannot run.

## Outcome

**What a browser can load sits under `public/`, an island or not; the top holds only what it
cannot.** That is `document/` (it renders through `remix/component/server`), `csrf-field/` (it
reads the request's context through `remix/middleware/`) and the four components that draw it
(`callout-actions-form/`, `dialog-actions-form/`, `panel-sign-out/`, `toast-action-form/`), beside
`hand-written-classes.ts` (`node:fs`) and `favicon/`. The page frames, the panel, the table, the
toasts' stack and `StatusTag` moved under `public/`, and the apps import them from there.

`packages/ui/public-boundary.test.ts` holds both sides: a module under `public/` imports only from
`public/` and the packages a browser runs, which today is the component runtime
(`remix/component`), and a module at the top imports something else.

## What follows

- A new component goes under `public/` unless it needs the request, the server's renderer or the
  disk; the test says which when it is put in the wrong place.
- An island that needs another package a browser can run adds it to the test's list; the list
  allows rather than denies, so a server-only package is caught without being named.
- Serving a folder is decided by where it is, not by a list: the asset server's `allowFiles`
  stays `public/**` and `ds/**`.
- A component that comes to need the request (a CSRF token, say) moves to the top, and an island
  that drew it takes the value as a prop instead, as `ActionMenu` takes `csrfToken`.
- [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md) describes the layout as it is.

## Turned down

- **A deny-list in `allowFiles`** — serve the whole package but the server-only folders. A new
  server-only module would be served by default, and an island that imported it would break in
  the browser instead of in the suite.
- **Moving only what an island draws today** (`StatusTag`) — the next island would meet the same
  wall, and whether a component belongs at the top would stay a judgment rather than a fact the
  imports decide.
