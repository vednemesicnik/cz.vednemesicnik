# 0102. Účty starts as a copy of Publikace's skeleton, the whole app behind one gate

- Date: 2026-12-01
- Issues: #1175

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

**Účty copies Publikace's skeleton**: `app/assets.ts`, `app/browser-target.ts`,
`app/data/database.server.ts`, the `isProduction()` rule, `server.ts` and the fake app's shape,
each with the names and comments of Účty. `packages/ui` stays the one shared package, and it holds
only what draws.

**The release gate of a Remix app takes the environment**: `isUnreleased(environment)` in
`app/release-gate.ts`, because nothing under `app/` reads `process.env`. Until `ucty-v1.0.0` the
whole app sits behind it: `releaseGate()` stands under the logger in the router and answers 404
on every path in production, files and assets included.

**No migration until a table is needed.** `db/migrations/` holds only `.gitkeep`;
`loadMigrations` reads subdirectories alone, and an empty run still writes the journal.

## What follows

- A fix in one copy is a fix to make in the other. The skeleton moves into a package of its own
  when a third Remix app (Schůzky) is built, or when a change has to land in both at once; until
  then the copy is cheaper than a package for two apps whose servers will grow apart.
- Publikace's first gate takes the environment the same way.
- The PR that releases Účty's first version takes `releaseGate()` out of the router; anything
  unreleased after that is gated where it is drawn and served.

## Turned down

- **A shared server package now** (`packages/server`): two apps, one of them a placeholder, do
  not yet show which parts stay identical; the database and asset code would carry options for
  differences nobody has met.
- **Gating each route instead of the whole app**: every route of Účty is unreleased until the
  first version, so one middleware high in the router says it once and also hides the files.
