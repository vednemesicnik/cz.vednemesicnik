# 0103. The Remix apps share their server code in packages/server-kit

- Date: 2026-12-01
- Issues: #1183

## Context

Účty started as a copy of Publikace's skeleton (log 0102): the asset server, the browser floor,
the database, the environment rule. Its next two issues need Publikace's Google sign-in,
session, CSRF, signed envelope and mail client (#1177, #1178), and Schůzky is designed on the
same stack (`apps/schuzky/docs/architecture.md` § The stack). A copy of security code is where a
fix lands in one app and is missed in another.

## Outcome

**`packages/server-kit` (`@vednemesicnik/server-kit`, private) holds the server code the Remix
apps share**, loaded from source as `packages/ui` is (log 0101):
- `createAppAssets()`, the asset server with `packages/ui` mounted;
- `serveAssets()`, `render()`, `requestAssets()`;
- the browser target;
- `openDatabase()`, `migrateDatabase(database, directory)`, `databasePath(environment, fallback)`;
- `isProduction()`, `isUnreleased()`, `requiredVariable()`, `optionalVariable()`;
- `ReportError`.

**The mechanism is shared; the policy and the defaults stay in the app.** Each app keeps a thin
module where it has defaults of its own: `app/assets.ts` (its root and entry),
`app/data/database.server.ts` (its file and migrations folder) and its environment module, which
re-exports `Environment` and `isProduction`, so most importers did not move.

**The design system's share image is part of every app's assets.** `shareImageHref` and `.jpg`
were Publikace's alone. The image is the design system's, so the factory resolves it for every
app rather than making the asset type generic over app-specific extras.

**The kit finds `packages/ui` from its own folder**, so no app names `../../packages/ui`, and the
mount holds wherever the apps sit, in the image too.

**No asset server mounts the kit**: none of it reaches a browser.

## What follows

- The Google sign-in, the session storage, CSRF, the signed envelope and the mail client move
  into the kit in the issue that first needs them in a second app (#1177, #1178), never copied.
  Who may sign in and how long a session lasts stay in each app (7 days fixed in Publikace and
  Účty, 30 days sliding in Schůzky).
- Each app's `server.ts`, fake app and `Document` stay its own. They differ in names, port and
  what they start, and a shared runner would trade about 30 lines for a callback API. Schůzky is
  the moment to look again.
- The image copies the kit's sources and its `node_modules` beside `packages/ui`'s; a new module
  in the kit needs nothing more there.

## Turned down

- **One generic `Assets<T>`** for app-specific extras: the one extra, the share image, belongs to
  the design system, not to an app.
- **A shim per moved module** in each app (`app/report.server.ts` re-exporting the kit): modules
  with nothing of the app in them are deleted, and their importers name the kit.
