# AGENTS.md — Úkoly

The task board of Vedneměsíčník, z. s., and its newsroom, on `ukoly.vednemesicnik.cz`:
`apps/ukoly` in the `cz.vednemesicnik` workspace. The repository's own guide — the layout, the
host, CI, branching, releases, the workflow skills and the shared rules — is the root
[AGENTS.md](../../AGENTS.md); this file is what holds for Úkoly alone, and paths below are
relative to `apps/ukoly`. [README.md](README.md) explains what it does; the plan of how it works
is [docs/product.md](docs/product.md), [docs/architecture.md](docs/architecture.md), with the data
model in its [§ Data model](docs/architecture.md#data-model), and
[docs/security.md](docs/security.md).

## Where the project stands

**Being built, behind its release gate.** The work is the epic
[#1842](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1842), on the board
[Úkoly (3)](https://github.com/orgs/vednemesicnik/projects/3) and in the milestone
`ukoly-v1.0.0`; its sub-issues are built one after another, in the epic's order. The written design
says what the first version does, and `app/routes.ts` which of its paths exist. The host serves the
app on `ukoly.vednemesicnik.cz` with its `UKOLY_` variables (#1854): it answers 503 there until the
production setup sets its secrets, then 404 on every path until `ukoly-v1.0.0` (#1856).

## Commands

Run them here in `apps/ukoly`, or from the root as `pnpm ukoly:<name>`. `pnpm install` runs
once at the root.

```sh
pnpm app:dev          # http://localhost:44500, restarts on change
pnpm app:start        # the same server with NODE_ENV=production and its variables
pnpm app:fake         # the app on a database in memory, http://127.0.0.1:44510/_fake
pnpm typecheck        # tsc --noEmit
pnpm test             # remix test --type server
pnpm app:doctor       # remix doctor, strict: a warning fails it
pnpm db:status        # remix db status — also db:migrate, db:rollback
pnpm db:types         # write app/data/schema.generated.ts from the migrations
pnpm db:down          # write the newest migration's down.sql
pnpm db:rebuild       # write a table's rebuild from a draft of its new CREATE TABLE
pnpm lint             # oxlint
pnpm format           # oxfmt --write
pnpm format:check
```

**Node 26 or newer**: `Temporal`, `node:sqlite` and the runtime's own TypeScript stripping.
**The database is `DATABASE_PATH`, `./db/ukoly.sqlite` by default**; `createUkoly` applies
pending migrations from `db/migrations` before its first request, and its migrations follow the
server kit's [docs/migrations.md](../../packages/server-kit/docs/migrations.md) whole. Its tables are
`people`, `administrators`, `sessions`, `boards`, `tasks`, `solvers`, `task_links`,
`task_events` and `deleted_tasks`; `app/data/schema.generated.ts` is written from
the migrations (`pnpm db:types`), and `app/data/schema-generated.server.test.ts` holds it to them.
`remix.json` is plain JSON with the same settings as
Publikace's, whose reasons are in [apps/publikace/AGENTS.md](../publikace/AGENTS.md) § Commands.

## What the app is

- **Remix 3 on the repository's host**, one more host in the Fly app `cz-vednemesicnik`, with its
  own SQLite file and variables `UKOLY_<name>`
  ([docs/architecture.md § The stack and where it runs](docs/architecture.md#the-stack-and-where-it-runs)).
  Refer to the `remix` skill (`../publikace/.agents/skills/remix/SKILL.md`, linked by
  `pnpm claude:link`).
- **It draws with `packages/ui`** ([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md)), declared as
  `workspace:*` with `remix` at the version the packages and the other Remix apps have.
- **It runs on `packages/server-kit`**
  ([packages/server-kit/AGENTS.md](../../packages/server-kit/AGENTS.md)). Úkoly keeps only its
  defaults (`app/assets.ts`, `app/data/database.server.ts`) and its policy.
- **A Google group decides who sees a board**, and a person takes a task on themselves; nobody is
  assigned ([docs/product.md](docs/product.md)). No page but the sign-in and the manual at `/manual`
  (`static/manual/`), a static page anybody reads, answers without a session.
- **Portál is the closest app.** Before building a mechanism, look at how Portál does it, and Žádosti
  where the architecture names it.

## For the workflow skills

What the repository's workflow skills read for Úkoly. Their map is the repository's
[docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm app:doctor` here, or `pnpm ukoly:<name>` from the root; CI runs them as `ukoly-*`
  (`.github/workflows/ukoly.yml`). A change in `packages/ui` or `packages/server-kit` runs the
  package's own too (`pnpm ui:<name>`, `pnpm server-kit:<name>`) and Úkoly's typecheck and suite.
- **Seeing a change** — `pnpm app:fake` (`http://127.0.0.1:44510/_fake`): the app on a database
  in memory, and the page of controls, where each fake of what the app calls has its switches: who
  Google signs in, and how the membership check answers. A person's answers are kept for 10 minutes,
  so set the check before they first sign in. The people, the boards and the tasks are in `app/fake-people.ts`,
  `app/seed-boards.server.ts` and `app/seed-tasks.server.ts`. Portál's fake draws its two cards when
  started with `SOURCE_URL_UKOLY=http://127.0.0.1:44510 pnpm portal:app:fake`. It listens on 127.0.0.1 alone.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md). They
  change in the PR that changes what they describe.
- **Manual** — [static/manual/index.html](static/manual/index.html), what the members of a board and
  administrators read at `/manual`, with its screenshots in `static/manual/img/`. It changes in the
  PR that changes a screen, a step or a rule it describes: the text, and a screenshot retaken from
  `pnpm app:fake` when the screen no longer looks like it. Its Czech goes through `/ask-copy`. The
  page is public, so a screenshot shows no story about people outside the association, such as the
  deleted task about donors in the fake's archive.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas
  (_VDM_UKOLY_APP_), the shared design system, the page map with its anchors (`11a`) and
  `03 K rozhodnutí`. Screen cutter, the repository's own: `pnpm -s design:screen "<saved file>" 11a`
  from the root.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md), which every thread to the
  copywriter opens with. The words in the drawings have been through the copywriter; a string no
  drawing carries goes through `/ask-copy`.
- **Commit scopes** — `ukoly` or `ukoly/<area>`: `board`, `tasks`, `order`, `archive`, `overview`,
  `settings`, `sources`, `auth`, `data`, `ui`, `copy` — `feat(ukoly/board): …`. The repository's
  own work keeps its scopes.
- **Rules** — Úkoly's rules (§ Agent Rules below) and the repository's shared rules; for a migration
  or a new table, the server kit's [docs/migrations.md](../../packages/server-kit/docs/migrations.md);
  the `remix` skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `ukoly`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed
  against **reaching `ukoly-v1.0.0`**: before it nobody uses the app, so what counts is what
  holds the build up.
  - **Urgent** — `dev` or CI is broken for Úkoly, so no issue of the epic can land;
  - **High** — it blocks the next issue in the epic's build order, or leaves a door
    [docs/security.md](docs/security.md) does not guard;
  - **Medium** — in the scope of v1, and nothing waits on it yet;
  - **Low** — polish, a departure from the drawing that misleads nobody, or anything after v1.

  Priority decides, age breaks a tie, a real blocker still holds. The skill filing an issue sets
  Priority and Effort itself, opens it with `--label ukoly` and adds it to the board
  [Úkoly (3)](https://github.com/orgs/vednemesicnik/projects/3), which holds no priority, and into
  the milestone `ukoly-v1.0.0` when v1 needs it.

  A version moves as Portál's does: a **patch** carries only fixes or only gated work, a **minor**
  turns on something new nobody has to change for, a **major** is something its users have to
  relearn. Only a major is planned, as a milestone
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Planning a version).

- **Release gate** — `isUnreleased(environment)` from `@vednemesicnik/server-kit/environment.ts`,
  re-exported by `app/environment.server.ts`, true only where `NODE_ENV` is `development` or
  `test`. Until `ukoly-v1.0.0` the whole app is gated in one place: `releaseGate()`
  (`app/release-gate.server.ts`) wraps the app's `fetch` in `createUkoly` and answers a bare 404 on
  every path in production, files and assets included, so no screen needs a gate of its own. The PR
  that releases the first version takes it out (#1856); after that, work not to be released yet is
  gated where it is drawn and served.
- **Traps** — § Things that will bite you below.

## Agent Rules

Úkoly is built on the stack, the tools and the UI package of Publikace, so **Publikace's rules
bind it**, as they bind `packages/ui`, Žádosti, Schůzky and Portál. Read the one that applies before acting;
the repository's shared rules (root [AGENTS.md](../../AGENTS.md) § Agent Rules) bind Úkoly as
well, and the web's rules never apply here. When Úkoly needs a rule Publikace does not have, it
gets `.agents/rules/` of its own.

- **Comments** — `../publikace/.agents/rules/comments/RULE.md`.
- **One Topic per File** — `../publikace/.agents/rules/one-topic-per-file/RULE.md`.
- **Component Files** — `../publikace/.agents/rules/component-files/RULE.md`.
- **Component API** — `../publikace/.agents/rules/component-api/RULE.md`, which also says the
  design system is drawn through `packages/ui`, as the lint rule `vdm/no-design-system-class`
  checks.
- **Test Mocks** — `../publikace/.agents/rules/test-mocks/RULE.md`.
- **Layout Mechanism** — `../publikace/.agents/rules/layout/RULE.md`.
- **No Layout Shift** — `../publikace/.agents/rules/no-layout-shift/RULE.md`.
- **CSS Before JS** — `../publikace/.agents/rules/css-before-js/RULE.md`.

## House style

As Publikace's ([apps/publikace/AGENTS.md § House style](../publikace/AGENTS.md#house-style)):

- `let` inside function bodies, `const` only for module-level constants; a boolean is a question
  (`is`, `has`, `can`); comments explain the code as it stands.
- **Czech in anything a user reads; English in code, identifiers, URL paths, query parameters,
  commit messages and issues.** `/boards/{key}/tasks/new`, never `/nastenky/…/ukoly/novy`.
- **Czech on a screen is written through `` tied`…` ``** from
  `@vednemesicnik/ui/public/typography.ts`.
- An issue title is a plain English sentence about the problem; `type(scope):` belongs to commits
  and PR titles.

## Things that will bite you

**The app starts in `createUkoly(environment)`, and nothing under `app/` reads `process.env`.**
A variable is read in `app/environment.server.ts` (with `requiredVariable` and
`optionalVariable` from the server kit), and one that production requires is added to
`checkConfiguration` too. `createUkoly` checks the configuration before it opens anything and
never listens, exits or handles a signal: the repository's host does that, and `server.ts` is
that host for Úkoly alone.

**One transaction at a time.** The app holds one SQLite connection, and a second `BEGIN` while
another request's transaction waits on an `await` fails, and a lone write in the meantime joins
that transaction and rolls back with it. Every write of Úkoly's stores goes through
`oneAtATime(database, …)` from `@vednemesicnik/server-kit/database.server.ts`, one queue per
database. Nothing inside it waits on another call of it, nor on anything but the database. Portál's
§ Things that will bite you has the traps of the typed queries.

**A request that needs a board asks `boardAccess()`, never the group alone.** Membership has three
answers, yes, no and _not known now_, and an administrator reads a board without being in its group
(`app/domain/membership.ts`). A board the person may not read answers the same as a key nobody
has: a 404, or the page of `10c` while any group cannot be checked.

**The request log leaves out the query of Google's return address and of an archive's search**
(`app/middleware/request-log.server.ts`). A route whose address carries something private is added
there.

**No design-system class is written by hand, from the first screen.** The lint rule
`vdm/no-design-system-class` fails on one: a screen draws the design system through
`packages/ui`, and a part the package lacks is added there in the change that needs it.

**`packages/ui/ds/` is a copy of the design system, not its source.** A change goes into the
design system first and is copied there whole, for every Remix app at once, and each block of
`components/bundle.css` the refresh changed is ported by hand into the `packages/ui` component that
owns it, in the same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)). A component
that knows Úkoly's domain or routes stays in Úkoly's `app/ui/`; a generic one goes into the
package.

**`oxfmt` formats Markdown too.** The pre-commit hook globs only code, so run `pnpm format` after
a change in `docs/` or the push fails on `format:check`.

**A test imports `assert` from `@vednemesicnik/server-kit/assert.ts`**,
**`css()` loses to `vdm-sr-only` on the same element**, and **a hydrated island's
`<input value>` is controlled**: Publikace's § Things that will bite you has all three.

## Data rules

**This repository is public. No real data belongs in it** — not in fixtures, tests, comments or
the design. Names and addresses are fictional, on two reserved `.test` domains:
`vednemesicnik.test` for the association (members, editors-in-chief, groups, the app's own
accounts in tests) and `external.test` for everybody outside it.

**Never open `.env`.** It will hold live secrets (the Google OAuth client, the session secret,
Portál's secret); on Fly.io they are `fly secrets` as `UKOLY_<name>`. `.env.example` documents
every variable by name and purpose — read that instead, and beware of `grep -r` from the
repository root, which reads `.env` before you can filter it out.
