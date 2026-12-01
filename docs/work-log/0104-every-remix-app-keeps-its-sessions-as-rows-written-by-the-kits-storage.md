# 0104. Every Remix app keeps its sessions as rows of one table shape, written by the kit's storage

- Date: 2026-12-01
- Issues: #1188, #1177

## Context

Účty's administrators sign in with Google as Publikace's editors do (#1177). Publikace's sign-in
was its own: the variables, the cookies, the session storage and the OAuth provider sat in
`apps/publikace/app`, beside its policy (who may sign in, the groups, the ten-minute re-checks).
Log 0103 settled that such a mechanism moves into `packages/server-kit` when a second app needs
it, and the policy stays in the app.

## Outcome

**The mechanism of the Google sign-in is `packages/server-kit/sign-in/`**: the variables, the
session cookie and the signed-in-until marker, the session storage, the OAuth provider for a
Workspace domain and `localPath()`. An app hands it its policy: the cookies' prefix, the
lifetime, the development origin and which session key holds the signed-in address.

**Every Remix app keeps its sessions as rows of a `sessions` table of one shape** (`id, email,
data, created_at, expires_at, last_seen_at`), written by the kit's storage. A row rather than a
cookie, so that removing a person deletes their sessions by `email` in the same transaction as
the removal; the lifetime is fixed when the row is inserted, and a save never brings back a row
ended while its request ran.

## What follows

- Účty's migration creates `sessions` in this shape (#1177), and so will Schůzky's and the
  portal's; its architecture names `email`, not an administrator's id.
- A fix to the session storage or the OAuth provider is made once, in the kit, and reaches
  every app; the kit's tests hold the behaviour, each app's suite holds its wiring.
- CSRF stays `remix/middleware/csrf` in each app's router, and the access decision stays each
  app's: Publikace's `decideAccess` and its re-checks did not move.

## Turned down

- **A foreign key to the person instead of `email`**: Publikace's table has none, and an
  anonymous session (the OAuth transaction before the sign-in) has no person; one shape for
  every app was worth more than a cascade.
- **Moving `decideAccess` and the re-checks too**: they are Publikace's policy, groups and
  proofreaders included; Účty's is a named list read on every request.
