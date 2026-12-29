# AGENTS.md — @vednemesicnik/server-kit

The server code the Remix apps of the repository share: what runs a Remix app here before its
first screen, and later the mechanisms more than one app needs. A private workspace package,
never deployed or tagged on its own: each app imports it from its sources, as it imports
`@vednemesicnik/ui`. The repository's guide is the root [AGENTS.md](../../AGENTS.md); the apps
on it are [Publikace](../../apps/publikace/AGENTS.md), [Žádosti](../../apps/zadosti/AGENTS.md),
[Schůzky](../../apps/schuzky/AGENTS.md), [Portál](../../apps/portal/AGENTS.md),
[Úkoly](../../apps/ukoly/AGENTS.md) and [Fakturace](../../apps/fakturace/AGENTS.md), whose jobs and
mail are still its own (#1982).

## What lives here

**What there is already is in [docs/modules.md](docs/modules.md)**, module by module. Read the
section that fits before writing a mechanism in an app, and add a module to it in the change that
adds it here. Its sections:

- serving, requests and pages: the asset server, the middlewares, the error pages, the toast after
  a redirect;
- environment, logs and reports;
- the database: opening, migrating, the write queue, typed rows, keys, the generated migrations'
  parts;
- dates and times;
- lists and Settings: an order somebody decides, pages, search among people;
- public forms, limits and uploads;
- calls between the apps and the scripts, in a signed envelope;
- e-mail (`mail/`), background jobs (`jobs/`), the Google sign-in (`sign-in/`), and the Google
  account an app works as (`app-account/`, `google/`);
- tests, fakes and an app served alone (`fixtures/`, `standalone/`), where the tests' `assert` is.

**A module belongs here** when two apps need the same mechanism and it knows no app's domain,
routes, screens or policy. The policy stays in the app: who may sign in, how long a session
lasts, an app's defaults (its database file, its migrations folder, its root). Each app keeps a
thin module where it has such defaults (`app/assets.ts`, `app/data/database.server.ts`) and
imports the rest from here by file, `@vednemesicnik/server-kit/environment.ts`.

**The conventions of every app's database are here too**: [docs/migrations.md](docs/migrations.md)
— how migrations are laid out, run, written and generated, how a table is rebuilt and how a
database is browsed — binds each Remix app whole, beside the code that keeps them.

**Nothing here is served.** No asset server mounts this package, so none of it reaches a
browser; a module a browser needs belongs in `packages/ui/public/`.

## Commands

Here in `packages/server-kit`, or from the root as `pnpm server-kit:<name>`:

```sh
pnpm typecheck        # tsc --noEmit
pnpm test             # remix test --type server
pnpm lint             # oxlint
pnpm format           # oxfmt --write
pnpm format:check
```

CI runs them as `server-kit-*` (`.github/workflows/server-kit.yml`) on every PR that touches the
package or `packages/ui`, whose design system its asset tests read, and the apps run their own
typecheck and suite on the same change. The asset tests build a server for
`fixtures/app-root`, an app's folder with a browser floor and an entry and nothing else.

## Rules

Publikace's rules bind this package too; read the one that applies before acting:

- **Comments** — `apps/publikace/.agents/rules/comments/RULE.md`.
- **One Topic per File** — `apps/publikace/.agents/rules/one-topic-per-file/RULE.md`.
- **Test Mocks** — `apps/publikace/.agents/rules/test-mocks/RULE.md`.

**One `remix`.** `remix` is a peer dependency at the apps' version, so `requestAssets()` reads
the app's async context and not a copy of its own. It is a dependency at the same version too,
because the image installs with `--prod`, which links no peer of a workspace package. A test at
the root (`server/shared-dependency-versions.test.ts`) holds the version, and that every app
and both packages resolve to one copy.
