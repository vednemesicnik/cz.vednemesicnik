# 0114. Schůzky starts on the server kit with an empty hand-written list, and the favicons are shared

- Date: 2026-12-06
- Issues: #1296, #1303
- Later: 0119, 0217

## Context

Schůzky (`apps/schuzky`) is the third Remix app. When Účty started (#1182), it copied
Publikace's skeleton — the asset server, the database, the environment rule, the release gate —
and the copies moved into `packages/server-kit` afterwards (0102, #1183). Since then the kit has
held all of it, and `packages/ui` has drawn more of the design system, while each app's
`app/design-system-classes.test.ts` lists the `vdm-*` classes it still writes by hand, a list
that may only shrink (0111). Účty's placeholder page wrote `vdm-signin__text` by hand.

The two favicons, `favicon.svg` and `favicon.ico`, sat in each app's `public/`, byte for byte the
same, and Schůzky would have been the third copy.

## Outcome

- **Schůzky's skeleton copies nothing the kit holds.** `createSchuzky` opens and migrates the
  database, builds the asset server and gates the app through the kit; Schůzky keeps only its
  defaults (`./db/schuzky.sqlite`, the port 44300) and `releaseGate()`, which answers 404 on
  every path in production until `schuzky-v1.0.0`.
- **Schůzky's `HAND_WRITTEN` starts empty.** Its placeholder draws `SignInCard` with the wordmark
  and the title only, without a sentence, because no part of `packages/ui` draws one.
- **The favicons live once, in `packages/ui/favicon/`.** The kit's `serveFavicons()` answers
  `/favicon.svg` and `/favicon.ico` at each app's root where `staticFiles(public/)` stood, and
  Publikace and Účty lose their `public/`. The web keeps its own copy: it is no Remix app and
  loads nothing from the package.

## What follows

Schůzky's screens draw the design system through `packages/ui` from the first one. A part the
package lacks — a field, the vote tile, the page shell's pieces Schůzky needs — is added there in
the change that needs it, or by the issue of epic #1251 that ports it; no Schůzky change adds to
its list. The folder `packages/ui/favicon/` holds nothing but the icons, because the middleware
serves all of it. [apps/schuzky/AGENTS.md](../../apps/schuzky/AGENTS.md) has the traps.

## Turned down

- **A sentence on the placeholder through a hand-written class** (`vdm-signin__text`), as Účty's
  had: it would open Schůzky's list with an entry that 0111 forbids adding.
- **One `Document`, `server.ts` and fake-app runner for every app**, the second look 0103 asked
  for at Schůzky. They are still copied: Publikace's `Document` carries a `head` slot and the
  page-change wait as the first thing in `body`, which a shared one would need as slots, and a
  shared runner would still trade about 30 lines per app for a callback API. A reason to look
  again is a fourth app, or a change that has to be made in all three copies at once.
- **A third copy of the favicons in `apps/schuzky/public/`**: the repository's rule moves code a
  second app needs into a package, and a static file is no different.
