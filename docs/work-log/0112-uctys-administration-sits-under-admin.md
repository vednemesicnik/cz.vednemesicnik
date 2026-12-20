# 0112. Účty's administration sits under `/admin`, and its session cookie goes nowhere else

- Date: 2026-12-04
- Later: 0175
- Issues: #1263, #1210, #1235, #1174

## Context

#1210 took the `/admin` prefix off Účty's administrators' pages on 3 Dec 2026. Nearly the whole
app was the administration, so the prefix seemed to say nothing, and each path was to say what is
on it (`/requests`, `/settings`, `/sign-in`). The session, the sign-in and CSRF then ran for a
list of first segments read from the route group `routes.admin`
(`apps/ucty/app/middleware/admin-only.server.ts`).

That list cost more than the prefix saved:

- every public page had to avoid every segment a later administrators' page might add;
- the matching needed a fix within a day: #1235 had to decode the segment the way the router does
  (`/%72equests`);
- the session cookie had `Path=/`, so the applicant's pages received it though nothing there
  reads it;
- nothing outside the app (Cloudflare rules, robots, log and Sentry filters) could tell the
  administration apart by one prefix.

Účty is behind its release gate until `ucty-v1.0.0`, so nothing outside links to these paths
yet. After the go-live a move would break the OAuth redirect URI, links in e-mails already sent
and bookmarks.

## Outcome

- **Every administrators' path is under `/admin`**: the list `/admin/requests`, one request
  `/admin/requests/:id` and its dialogs, `/admin/settings`, `/admin/sign-in`, `/admin/sign-out`
  and Google's `/admin/sign-in/google/callback`. `/admin` itself has no page and leads to the
  list. No public path starts with `/admin`, and a test says so.
- **One segment scopes the session.** `isAdminPath()` compares the decoded first segment with
  `admin`, and the session cookie is `Path=/admin`. The kit's sign-in cookies take a `path` for
  this, `/` unless an app narrows it (`packages/server-kit/sign-in/cookies.ts`). Publikace keeps
  `/`.
- **An encoded `admin` segment is sent to the plain one** (`plainAdminPath()`, a 308), before
  the session or anything else runs. The router decodes `/%61dmin/requests` and serves it. A
  browser matches a cookie's `Path` against the path as written, though, so the session would not
  come with it, and a signed-in administrator would bounce between the sign-in and that address
  without end.
- **The route keys follow Publikace's**: the requests are a group of their own,
  `routes.admin.requests` with `index` and `show`, and a dialog at its own address is `ask…`
  beside its action (`askCorrectName`/`correctName`, `askMarkDone`/`markDone`,
  `askDecline`/`decline`). The group has its own controller (`actions/admin/requests/`), as
  Publikace maps one controller per group. The tests take every path from `routes`.

## What follows

Another administrators' page needs only to sit under `/admin`. The production OAuth client,
registered in #1227 under the old path, must authorise
`https://ucty.vednemesicnik.cz/admin/sign-in/google/callback` before the go-live
(`docs/_deploy-to-fly.md`); a local one for `pnpm app:dev` needs the same path on
`http://localhost:44200`. Účty's canvas draws the old addresses on its URL lines until a design
question redraws them. The written design is [apps/ucty/docs/security.md](../../apps/ucty/docs/security.md)
§ Signing in, and who sees what.

## Turned down

- **Keeping the root with a segment list and `Path=/`**: every point under _Context_ stays.
- **Narrowing the cookie with the paths at the root**: a cookie takes one `Path`, and the
  administration had four first segments.
