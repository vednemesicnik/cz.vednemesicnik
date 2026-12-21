# AGENTS.md — Portál

The intranet of Vedneměsíčník, z. s., and its newsroom, on `portal.vednemesicnik.cz`:
`apps/portal` in the `cz.vednemesicnik` workspace. The repository's own guide — the layout, the
host, CI, branching, releases, the workflow skills and the shared rules — is the root
[AGENTS.md](../../AGENTS.md); this file is what holds for Portál alone, and paths below are
relative to `apps/portal`. [README.md](README.md) explains what it does; the plan of how it works
is [docs/product.md](docs/product.md), [docs/architecture.md](docs/architecture.md), with the data
model in its [§ What it keeps](docs/architecture.md#what-it-keeps), and
[docs/security.md](docs/security.md).

## Where the project stands

**Built, and released as `portal-v1.0.0`.** The written design was settled on 1 and 2 Dec 2026
(decisions 1–16 of [docs/product.md](docs/product.md)), the security document and the data model
on 17 Dec 2026 (#1498, decisions 17–19), and the screens are drawn in the canvas
([docs/design-project.md](docs/design-project.md)). The work is the epic
[#1497](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1497), on the board
[Portál (9)](https://github.com/orgs/vednemesicnik/projects/9) and in the milestone
`portal-v1.0.0`; its sub-issues are filed in build order. This folder is the workspace package
`portal`: `createPortal`, its SQLite database, the asset server on `packages/ui` and the fake app
(#1499); the Google sign-in, the groups asked of the membership script, the panel, Settings and a
placeholder overview listing the person's sections (#1500); the links on their page `/links` and
on the overview (#1501). The guides, built by #1502, left on 18 Dec 2026 for an app of their own,
Dokumenty (#1546, deferred), and are parked in `apps/dokumenty` (#1547). The dashboard's sources
are built on Portál's side, with fake sources in place of the real ones (#1504); Publikace answers
first (#1505), then Žádosti (#1567) and Schůzky (#1568), and Publikace what waits for
editors-in-chief and proofreaders (#1573). The manual sits at `/manual` (#1553), and Settings orders the sections (#1555).
The host serves it on `portal.vednemesicnik.cz` with its `PORTAL_` variables (#1507), set up for
production in #1508, and every deploy asks its sign-in and its manual through the Fly origin.

## Commands

Run them here in `apps/portal`, or from the root as `pnpm portal:<name>`. `pnpm install` and
`pnpm claude:skills:link` run once at the root.

```sh
pnpm app:dev          # http://localhost:44400, restarts on change
pnpm app:start        # the same server with NODE_ENV=production and its variables
pnpm app:fake         # the app on a database in memory, http://127.0.0.1:44410/_fake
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
**The database is `DATABASE_PATH`, `./db/portal.sqlite` by default**; `createPortal` applies
pending migrations from `db/migrations` before its first request, and its migrations follow the server kit's
[docs/migrations.md](../../packages/server-kit/docs/migrations.md) whole: how they are laid out
and run, that one that has run is never edited, how the SQL is written (a CUID for every row,
`TEXT` references, `ORDER BY rowid` for the order of writing), what is generated from it and how a
table is rebuilt. `remix.json` is plain JSON with the same settings as Publikace's, whose reasons are
in [apps/publikace/AGENTS.md](../publikace/AGENTS.md) § Commands.

## What the app is

- **Remix 3 on the repository's host.** One more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the web and the other apps, with its own SQLite file
  and variables `PORTAL_<name>`
  ([docs/architecture.md § The stack and where it runs](docs/architecture.md#the-stack-and-where-it-runs)).
  Refer to the `remix` skill (`../publikace/.agents/skills/remix/SKILL.md`, linked by
  `pnpm claude:skills:link`).
- **It draws with `packages/ui`.** `@vednemesicnik/ui` holds the design system's copy, the
  generic components and the favicons ([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md)).
  Portál declares it as `workspace:*` and `remix` at the same version the packages and the other
  Remix apps do; its asset server mounts the package as `ui` and allows its `public/**`,
  `ds/fonts/**` and `ds/assets/**` only.
- **It runs on `packages/server-kit`.** `@vednemesicnik/server-kit` holds the server code the
  Remix apps share: the asset server's factory, the database's opening and migrating, the
  environment rule, the release gate's helper, the favicons' middleware, the Google sign-in and
  its sessions, the membership script's client and the signed envelope
  ([packages/server-kit/AGENTS.md](../../packages/server-kit/AGENTS.md)). Portál keeps only its
  defaults (`app/assets.ts`, `app/data/database.server.ts`) and its policy.
- **Everybody on the domain signs in; groups decide what they see.** The groups listed in
  Settings each open a section, asked of `SCRIPT__Auth__Group_Membership`
  ([docs/architecture.md § Sign-in and groups](docs/architecture.md#sign-in-and-groups)).
- **Its own links and the others' counts.** The portal keeps links per section; what waits in
  the other apps it asks of each source, which answers counts and a link, never names
  ([docs/architecture.md § Sources](docs/architecture.md#sources)). No path but the sign-in
  and the manual at `/manual` (`static/manual/`), a static page anybody reads, answers without
  a session.

## For the workflow skills

What the repository's workflow skills read for Portál. Their map is the repository's
[docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm app:doctor` here, or `pnpm portal:<name>` from the root; CI runs them as `portal-*`
  (`.github/workflows/portal.yml`). A change in `packages/ui` or `packages/server-kit` runs the
  package's own too (`pnpm ui:<name>`, `pnpm server-kit:<name>`) and Portál's typecheck and suite.
- **Seeing a change** — `pnpm app:fake` (`http://127.0.0.1:44410/_fake`): the app on a database
  in memory, and the page of controls where each fake the app calls has its switches: who the Google sign-in
  returns (Marie Horáková, the first administrator, in every group; Jana Nováková in `vsichni@`;
  Tomáš Dvořák in `sefredaktorstvo@`; Eva Malá in no group; an account off the domain; a failed
  return), what a silent sign-in meets at Google (that account alone, or each answer that asks for
  a choice) and how the group-membership script answers (by its groups, not at all, or knowing no
  group), and what each fake source answers (its cards, nothing waiting, an empty list, slowly,
  an error, a refused signature, or more than counts). With
  `SOURCE_URL_PUBLIKACE=http://127.0.0.1:44110` it asks a running `pnpm publikace:app:fake`
  instead of its fake Publikace, where Marie Horáková and Tomáš Dvořák are editors-in-chief and
  Marie a proofreader too, and
  with `SOURCE_URL_ZADOSTI=http://127.0.0.1:44210` a running `pnpm zadosti:app:fake`, where Marie
  Horáková is the administrator, and with `SOURCE_URL_SCHUZKY=http://127.0.0.1:44310` a running
  `pnpm schuzky:app:fake`, where Marie Horáková is the first administrator and the meetings are
  those made there. It
  listens on 127.0.0.1 alone. `pnpm app:dev` will sign in with the real Google,
  which an agent cannot drive: say so and hand that check to the user.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md). They
  change in the PR that changes what they describe.
- **Manual** — [static/manual/index.html](static/manual/index.html), what members, editors and
  administrators read at `/manual`, with its screenshots in
  `static/manual/img/`. It changes in the PR that changes a screen, a step or a rule it
  describes: the text, and a screenshot retaken from `pnpm app:fake` when the screen no longer
  looks like it. Its Czech goes through `/ask-copy`.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas (_Portál._),
  the shared design system, the page map with its anchors (`11a`) and `03 K rozhodnutí`. The pages
  follow Publikace's conventions (`.sec`, `.dec`, `.anno`), so its screen cutter reads them:
  `pnpm publikace:design:screen "<saved file>" 11a` from the root. Where the canvas drew again
  what another app has settled (the sign-in, Settings, the panel), the settled answer is the
  starting point.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md), which every thread to the
  copywriter opens with. Until the copywriter has been through a string, the Czech in the canvas
  and in the code is working copy.
- **Commit scopes** — `portal` or `portal/<area>`: `dashboard`, `links`, `sources`,
  `settings`, `auth`, `data`, `ui`, `copy` — `feat(portal/links): …`. The repository's
  own work keeps its scopes.
- **Rules** — Portál's rules (§ Agent Rules below) and the repository's shared rules; for a migration or a new table, the server kit's
  [docs/migrations.md](../../packages/server-kit/docs/migrations.md); the `remix`
  skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `portal`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed
  against **the live app doing its job**, since `portal-v1.0.0`: a person on the domain signs
  in and sees the sections of their groups, their links and the other apps' cards, and the
  members keep the links.
  - **Urgent** — production is broken: a person cannot sign in, the overview or the links do not
    load, or Settings cannot be saved; the fix goes out as a hotfix;
  - **High** — it loses or corrupts data, shows a section or a link to somebody whose groups do
    not open it, or leaves a door [docs/security.md](docs/security.md) does not guard;
  - **Medium** — a person, a member or an administrator meets it and it misleads or slows them,
    nothing waits on it;
  - **Low** — can wait: polish, a departure from the drawing that misleads nobody, a second way to
    do what works.

  Priority decides, age breaks a tie, a real blocker still holds. The skill filing an issue sets
  Priority and Effort itself, opens it with `--label portal` and adds it to the board
  [Portál (9)](https://github.com/orgs/vednemesicnik/projects/9), which holds no priority.

  A version moves as Žádosti's does: a **patch** carries only fixes or only gated work, a **minor**
  turns on something new nobody has to change for, a **major** is something its users have to
  relearn. Patches and minors are not planned: a release names the next one by what it carries.
  Only a major is planned, as a milestone (`portal-v2.0.0`) that the first issue whose work needs
  it creates ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Planning a version).

- **Release gate** — `isUnreleased(environment)` from `@vednemesicnik/server-kit/environment.ts`,
  re-exported by `app/environment.server.ts`, true only where `NODE_ENV` is `development` or
  `test`. It takes the environment `createPortal` was handed, since nothing under `app/` reads
  `process.env`. Work not to be released yet is gated by it where it is drawn and served, and its
  route or action answers 404 in production.
- **Traps** — § Things that will bite you below.

## Agent Rules

Portál is built on the stack, the tools and the UI package of Publikace, so **Publikace's rules
bind it**, as they bind `packages/ui`, Žádosti and Schůzky. Read the one that applies before acting;
the repository's shared rules (root [AGENTS.md](../../AGENTS.md) § Agent Rules) bind Portál as
well, and the web's rules never apply here. When Portál needs a rule Publikace does not have, it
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
  commit messages and issues.** `/links/new`, never `/odkazy/novy`.
- **Czech on a screen is written through `` tied`…` ``** from
  `@vednemesicnik/ui/public/typography.ts`.
- An issue title is a plain English sentence about the problem; `type(scope):` belongs to commits
  and PR titles.

## Things that will bite you

**The app starts in `createPortal(environment)`, and nothing under `app/` reads `process.env`.**
A variable is read in `app/environment.server.ts` (with `requiredVariable` and
`optionalVariable` from the server kit), and one that production requires is added to
`checkConfiguration` too. `createPortal` checks the configuration before it opens anything and
never listens, exits or handles a signal: the repository's host does that, and `server.ts` is
that host for Portál alone.

**One transaction at a time.** The app holds one SQLite connection, and a second `BEGIN` while
another request's transaction waits on an `await` fails, and a lone write in the meantime joins
that transaction and rolls back with it. Every write of Portál's stores goes through
`oneAtATime(database, …)` from `@vednemesicnik/server-kit/database.server.ts`, one queue per
database. Nothing inside it waits on another call of it, nor on anything but the database.

**A store queries through `app/data/schema.generated.ts`**, never by hand from an untyped row:
data-table's `find`, `create`, `update` and `query(…)`, and a test sets its rows up with
`database.create(<table>, …)`. `sql` is for what the builder has no words for (`ORDER BY rowid`, a
table joined twice, `NOT EXISTS`), its rows read with `readTableRows()` or `readRow()` from the
server kit's `row-reader.server.ts`. The file is written by `pnpm db:types`, never edited.

**The typecheck reads neither SQL nor what a `create` leaves out.** After a change of the schema,
search `sql` for the column's name, and give a new required column to every `create` and `upsert`
of its table: they take a part of a row, so a missing one fails only when it runs.

**A comparison in `where` is a call, not an object.** `where: { removed_at: { lt: … } }` passes the
typecheck and fails when it runs; `where: lt(links.removed_at, …)` is the one that works.

**No design-system class is written by hand, from the first screen.** The lint rule
`vdm/no-design-system-class` fails on one: a screen draws the design system through
`packages/ui`, and a part the package lacks is added there, as the dashboard card was (#1504),
in the change that needs it.

**`packages/ui/ds/` is a copy of the design system, not its source.** A change goes into the
design system first and is copied there whole, for every Remix app at once, and each block of
`components/bundle.css` the refresh changed is ported by hand into the `packages/ui` component that
owns it, in the same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)). A component
that knows Portál's domain or routes stays in Portál's `app/ui/`; a generic one goes into the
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
accounts in tests) and `external.test` for everybody outside it (the address of a link
elsewhere).

**Never open `.env`.** It will hold live secrets (the Google OAuth client, the session secret, the
sources' secrets); on Fly.io they are `fly secrets` as `PORTAL_<name>`. `.env.example` documents
every variable by name and purpose — read that instead, and beware of `grep -r` from the
repository root, which reads `.env` before you can filter it out.
