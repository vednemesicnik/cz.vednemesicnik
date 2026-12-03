# 0109. The host starts every Remix app through one start, environment and reporter

- Date: 2026-12-03
- Issues: #1176

## Context

Log [0092](0092-the-host-serves-publikace-from-its-prefixed-variables-and-only-its-start-fails-alone.md)
put Publikace behind the host with four files of its own: `server/start-publikace.ts`,
`server/publikace-environment.ts`, `server/report-publikace-error.ts` and
`server/is-publikace-host.ts`. It said a third application would join "the same way: its own
hosts, its own prefix and its own start". #1176 is that application, Účty, and its issue asked
for a `server/ucty-environment.ts` "as Publikace's does".

Nothing in the four files knew Publikace beyond its name, its prefix and its hosts. Copied for
Účty, they would have been the same code twice, which the repository's own rule turns down: code
moves rather than being copied when a second app needs it (logs 0101, 0103, 0107).

In Docker on one CPU and 1 GB, the host used 245 MiB with the web alone (both apps refused for
lack of configuration), 366 MiB with Účty started, and 381 MiB with the web, Publikace and Účty
all started, before any of them compiled an asset.

## Outcome

**The host starts every Remix app through the same four pieces, each given the app's names.**

- `startApp({ name, environment, load, reportError })` (`server/start-app.ts`) holds requests
  until the start finishes, logs `[<name>]` and answers 503 on a refused or failed start.
- `appEnvironment(prefix, process.env)` (`server/app-environment.ts`) hands the app its own
  `<PREFIX><name>` variables without the prefix, adds the host's `NODE_ENV`, and refuses anything
  but `production` on Fly.
- `createAppErrorReporter({ app, … })` (`server/report-app-error.ts`) tags Sentry with
  `app: <folder>`.
- `server/app-hosts.ts` lists each app's hosts.

`server.ts` keeps one table of the apps: folder, entry, export, hosts, prefix and name.
`createHostHandler` takes a list of apps and gives a request to the one whose hosts hold its
hostname.

**One contract for every app.** `CreateApp` in `server/start-app.ts` is the shape the host
loads, and each app's typecheck holds its entry to it (`app/host-contract.test.ts`). One
lefthook command, `host-contract`, and both apps' CI filters watch the two host files that
contract reads.

**What stays each app's own** is what 0092 named: its hosts, its prefix and its start, which
fails alone. Účty's are `ucty.vednemesicnik.cz` and `ucty.localhost`, `UCTY_`, and
`/data/ucty.sqlite`, which the backup script copies beside the others.

**The host's code calls the apps by English names; what names a real thing keeps the app's.**
The host's constants and its log say `PUBLICATIONS_HOSTS`, `ACCOUNTS_HOSTS`, `[publications]`
and `[accounts]`, as the rest of its code is English. The folder, the entry and its export,
the domain, the variables' prefix and the Sentry tag stay `publikace` and `ucty`. The prefix
names `fly secrets` already set for Publikace, and the tag the issues and filters Sentry
already holds for it, so neither changes with the host's code.

## What follows

A fourth Remix app joins with one row in `APPS`, one set in `server/app-hosts.ts`, its
`ENV` lines and source copies in the image, its migrations in `deploy.yml`'s filter, its file in
the backup script and a contract test of its own. Nothing in `server/` is copied.

Until the go-live sets Účty's secrets, its start is refused in production. So
`ucty.vednemesicnik.cz` answers 503, and each machine start logs one `[accounts] the start
failed` line and sends one Sentry event (`app: ucty`, `area: startup`). The deploy's smoke test for Účty waits for
that go-live, since today it would test a 503.

The memory figures are from rest. Log 0092's 448 MB for the web and Publikace included
Publikace's compiled assets, and the web's production peak was 471 MB of 965. Watch the
machine's memory after the go-live, when Účty compiles its own.

## Turned down

- **A copy of the four files for Účty**, as the issue worded it. Two copies of the same start
  would drift, and a third app would make three.
- **An English Sentry tag** (`app: publications`). Publikace's new errors would leave the issues
  and filters under `app: publikace`.
- **Renaming the apps' own identifiers** (`createUcty`, `createPublikace`) in this change. They
  belong to the apps, whose code calls itself by its name throughout; moving that convention
  is a change of both apps, not of the host.
