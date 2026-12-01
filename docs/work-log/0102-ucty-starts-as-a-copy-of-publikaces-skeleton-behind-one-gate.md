# 0102. Účty starts as a copy of Publikace's skeleton, the whole app behind one gate

- Date: 2026-12-01
- Issues: #1175, #1183

## Context

Účty (`apps/ucty`) needed an app to build its screens in, on Publikace's stack
(`apps/ucty/docs/architecture.md` § The stack). What a Remix app of this repository needs before
its first screen — the asset server on `packages/ui` and its browser floor, the SQLite database
migrated at startup, the configuration read from a record rather than `process.env`, a
`create<App>(environment)` that owns no process — already existed in Publikace, written for it.
The repository's release gate (`docs/_branching-model.md` § Unreleased work behind a gate) had a
helper in the web only; Publikace's guide names `isUnreleased()` but no Publikace issue had needed
it.

## Outcome

**Účty copies Publikace's skeleton, for one issue**: `app/assets.ts`, `app/browser-target.ts`,
`app/data/database.server.ts`, the `isProduction()` rule, `server.ts` and the fake app's shape,
each with the names and comments of Účty. The copy lets Účty run now; #1183 moves the shared part
into a server-only package, `packages/server-kit`, before Účty's next issue. `packages/ui` stays
the package of what draws.

**The release gate of a Remix app takes the environment**: `isUnreleased(environment)` in
`app/release-gate.ts`, because nothing under `app/` reads `process.env`. Until `ucty-v1.0.0` the
whole app sits behind it: `releaseGate()` stands under the logger in the router and answers 404
on every path in production, files and assets included.

**No migration until a table is needed.** `db/migrations/` holds only `.gitkeep`;
`loadMigrations` reads subdirectories alone, and an empty run still writes the journal.

## What follows

- The skeleton does not wait for a third app. Účty's next two issues need Publikace's sign-in,
  session, CSRF, signed envelope and mailer (#1177, #1178), and a copy of security code is where
  a fix lands in one place and is missed in another. So #1183 moves the skeleton into
  `packages/server-kit` first, and #1177 and #1178 move the sign-in and the mail client there
  when Účty needs them, instead of copying them. The mechanism is shared; the policy (who may
  sign in, how long a session lasts) stays in each app.
- Until #1183 lands, a fix in one copy is a fix to make in the other.
- Publikace's first gate takes the environment the same way.
- The PR that releases Účty's first version takes `releaseGate()` out of the router; anything
  unreleased after that is gated where it is drawn and served.

## Turned down

- **Waiting for a third Remix app before sharing**: the sign-in Účty needs next would be copied
  first, and Schůzky's design already names the same stack.
- **Moving the sign-in and the mail client into the package with the skeleton**: they move with
  the issue that first needs them in a second app, where it shows which parts are mechanism and
  which are one app's policy.
- **Gating each route instead of the whole app**: every route of Účty is unreleased until the
  first version, so one middleware high in the router says it once and also hides the files.
