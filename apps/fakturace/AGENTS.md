# AGENTS.md — Fakturace

The invoices of Vedneměsíčník, z. s.: `apps/fakturace` in the `cz.vednemesicnik` workspace. The
repository's own guide — the layout, the host, CI, branching, releases, the workflow skills and the
shared rules — is the root [AGENTS.md](../../AGENTS.md); this file is what holds for Fakturace alone,
and paths below are relative to `apps/fakturace`. [README.md](README.md) explains what it is; how it
works is [docs/product.md](docs/product.md), [docs/architecture.md](docs/architecture.md) and
[docs/security.md](docs/security.md).

## Where the project stands

**Not released: the host serves it behind the release gate**, on `fakturace.vednemesicnik.cz` (#1953).
The app was written in a repository of its own and joined this one as a cleaned working tree, without
its history
([log 0229](../../docs/work-log/0229-fakturace-joins-the-repository-as-a-cleaned-working-tree-without-its-history.md)).
It runs on the server kit's database (#1951), sign-in and configuration (#1981), background jobs, signed
calls and mailer (#1982), and it still stands apart from the other Remix apps in its components. The
parts of #1603 bring it over one by one, and
[docs/architecture.md § What is still its own](docs/architecture.md#what-is-still-its-own) says which
issue moves what. **Until its part comes, a mechanism stays as it is:** do not copy one from another
app into it, and do not take its own as the example for another app.

## Commands

Run them here in `apps/fakturace`, or from the root as `pnpm fakturace:<name>`. `pnpm install` runs
once at the root.

```sh
pnpm app:dev          # http://localhost:44600, restarts on change, made-up invoices in an empty database; asks the real ARES
pnpm app:fake         # http://127.0.0.1:44610, everything outside faked, controls at /_fake
pnpm app:hmr          # the same address, components swapped in place instead of a restart
pnpm app:start        # the server as production runs it, with its variables; 404 everywhere until the release gate goes
pnpm typecheck        # tsc --noEmit
pnpm test             # remix test --type server
pnpm test:e2e         # the tests that drive a browser; needs `pnpm exec playwright install chromium` once
pnpm app:doctor       # remix doctor, strict: a warning fails it
pnpm db:status        # which migrations have run — also db:migrate, db:rollback
pnpm import:invoices  # the old spreadsheet's invoices, once at the go-live; writes only with --write
pnpm db:types         # the row types from up.sql — also db:down, the generated down.sql, and db:rebuild
pnpm lint             # oxlint
pnpm format           # oxfmt --write
pnpm format:check
```

**Node 26 or newer**: `Temporal`, `node:sqlite` and the runtime's own TypeScript stripping. On an
older Node the suite fails with `Temporal is not defined`, which reads as a broken test.

**The database is `DATABASE_PATH`, `./db/fakturace.sqlite` by default**, and it is the whole state of
the app. How a migration is written and generated is the server kit's
[docs/migrations.md](../../packages/server-kit/docs/migrations.md).

## Layout

```
app/
  domain/       the rules; imports no store
  data/         the store on SQLite, a module and a suite for each thing it keeps
  actions/      controllers and their pages, one directory for each route group
  ui/           shared components and the design tokens
  middleware/   auth, repository and the rest of the request's chain
  auth/         the session's keys, and apart from it who may come in
  gas/          the calls to the Apps Script services
  jobs/         the background jobs: when each runs, what it does, the words of it
  google/       the accountant's sheet, written as the app's Google account
  registry/     the business register (ARES)
  **/public/    source the browser may fetch, beside whoever owns it, compiled
db/migrations/  the schema as SQL
scripts/        the fake app, and the import of the old invoices, removed after the go-live
public/         files served as they are: the favicon and the logos
```

**Two different `public/`s.** The root one is served unchanged at `/`. The ones inside `app/` are
source, compiled by `app/assets.ts` under `/assets`, and they are a boundary: a module is reachable by
a browser because it sits in one. Every value an island imports has to sit in a `public/` too; a
type-only import crosses freely.

**Tests lie beside the code.** One that needs a browser is `foo.test.e2e.ts`: `app/test-page.server.ts`
opens pages of the fake app with a person signed in. `app/test-app.server.ts` runs the whole app for a
server test, on fakes and a database of its own. A test for one screen lies beside that screen's controller. A suffix no script asks for
(`*.test.browser.ts`) runs nowhere.

## Where a change belongs

- **A rule about invoices** — `app/domain/`, which imports nothing from `app/data/`.
- **What an act does to an invoice** — `app/data/invoice-transitions.ts`, which touches no table.
- **What is stored** — the module of `app/data/` that keeps it, its case in the suite of the same
  name; what holds across them (the queue, a failed write, the constraints) in `turn.server.test.ts`.
  A test takes its store from `test-repository.server.ts`.
- **What the browser fetches** — the `public/` of its narrowest owner: the route's for one route,
  `app/ui/public/` for two.

## For the workflow skills

What the repository's workflow skills read for Fakturace. Their map is the repository's
[docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e` and
  `pnpm app:doctor` here, or `pnpm fakturace:<name>` from the root; CI runs them as `fakturace-*`
  (`.github/workflows/fakturace.yml`). The push hook leaves `test:e2e` to CI.
- **Seeing a change** — `pnpm app:fake`, `http://127.0.0.1:44610`, on made-up invoices in memory; its
  controls at `/_fake` choose who signs in and what the group answers, and show the e-mails and the
  documents that left. A real sign-in, e-mail, PDF, mailbox or spreadsheet is handed to the user as a
  named check.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md), [docs/security.md](docs/security.md) and
  [docs/signature.md](docs/signature.md). They change in the PR that changes what they describe.
- **Manual** — none yet: #1956 writes it over the finished screens.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas
  (_VDM_FAKTURACE_APP_), the shared design system, and the anchors (`7g`). Screen cutter, the
  repository's own: `pnpm -s design:screen "<saved file>" 7g` from the root, or with `-w` here.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md), which every thread to the
  copywriter opens with. A new string goes through `/ask-copy`.
- **Commit scopes** — `fakturace` or `fakturace/<area>`: `invoices`, `customers`, `recurrence`,
  `document`, `mail`, `settings`, `auth`, `data`, `ui`, `copy` — `feat(fakturace/invoices): …`. The
  repository's own work keeps its scopes.
- **Rules** — § Agent Rules below and the repository's shared rules; for a migration or a new table,
  the server kit's [docs/migrations.md](../../packages/server-kit/docs/migrations.md); the
  `remix` skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `fakturace`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed until
  `fakturace-v1.0.0` against **the go-live** (#1956): an invoice is issued, sent and paid here and the
  old script is retired.
  - **Urgent** — nothing before the release;
  - **High** — the go-live cannot happen without it, or an invoice, a number or a payment could come
    out wrong;
  - **Medium** — whoever invoices meets it and it misleads or slows them;
  - **Low** — can wait: polish, a second way to do what works.

  Priority decides, age breaks a tie, a real blocker still holds. The skill filing an issue sets
  Priority and Effort itself, opens it with `--label fakturace` and adds it to the board
  [Fakturace (5)](https://github.com/orgs/vednemesicnik/projects/5), which holds no priority.
  Versions are semver, as the other Remix apps'.

- **Release gate** — the whole app: `releaseGate()` in `app/fakturace.server.ts` answers 404 on every
  path in production and holds the background work, until #1956 takes it off.
- **Traps** — § Things that will bite you below.

## Agent Rules

**Publikace's rules bind Fakturace**, as they bind every Remix app. Read the one that applies before
acting; the repository's shared rules (root [AGENTS.md](../../AGENTS.md) § Agent Rules) bind it as well,
and the web's never apply here.

- **Comments** — `../publikace/.agents/rules/comments/RULE.md`.
- **One Topic per File** — `../publikace/.agents/rules/one-topic-per-file/RULE.md`. The files over the
  limit are named in `.oxlintrc.json`, and **the list may only shrink**.
- **Component Files** — `../publikace/.agents/rules/component-files/RULE.md`.
- **Component API** — `../publikace/.agents/rules/component-api/RULE.md`. What it says about drawing
  through `packages/ui` holds from #1954 on.
- **Test Mocks** — `../publikace/.agents/rules/test-mocks/RULE.md`.
- **Layout Mechanism** — `../publikace/.agents/rules/layout/RULE.md`.
- **No Layout Shift** — `../publikace/.agents/rules/no-layout-shift/RULE.md`.
- **CSS Before JS** — `../publikace/.agents/rules/css-before-js/RULE.md`.

## House style

As Publikace's ([apps/publikace/AGENTS.md § House style](../publikace/AGENTS.md#house-style)):

- `let` inside function bodies, `const` only for module-level constants; a boolean is a question
  (`is`, `has`, `can`); comments explain the code as it stands.
- **Czech in anything a user reads; English in code, identifiers, commit messages and issues.** Some
  URL segments are Czech (`/customers/{id}/opakovani`); a new one is English.
- Money is whole hellers. Dates are `Temporal`, stored as ISO text.

## Things that will bite you

**Never edit a migration that has run.** The journal keeps a sha256 of `up.sql`, so changing even a
comment makes the runner refuse the database with `Migration checksum drift detected`, and the
repository's commit hook refuses the change. A local database from before #1951 is refused with
`is missing from current migrations`: delete `db/fakturace.sqlite`, with the
signatures of that time in `db/blobs/`, and start again.

**A turn inside a turn waits for itself, for good.** Every public method of the store is one turn in
the queue (`app/data/turn.server.ts`), so a function under one takes the handle it is given and never
calls `readInTurn`, `writeInTurn` or a method of the store.

**`hashIssuer` is an address.** `invoices.issuer_hash` points into a table addressed by content. Change
what the hash covers and every stored invoice points at a row that does not exist. A test pins it; when
it fails, the fix is almost never the expected value.

**A runtime attribute of Remix is spelled `data-rmx-…`.** An element with `rmx-document` is treated as
if it had none, and the link is intercepted instead of being left to the browser.

**A bare `data-x` in JSX is written as `data-x="true"`**, so a selector or a test asks for the
attribute, not for an empty value.

**A test helper that is not named `*.test.ts` takes its runner as an argument.** One that imports
`describe` and `it` itself can lose all its tests while the run stays green.

**A test imports `assert` from `@vednemesicnik/server-kit/assert.ts`**, since `node:assert` holds two
different `Temporal` values for equal.

**`oxfmt` formats Markdown too.** The pre-commit hook globs only code, so run `pnpm format` after a
change in `docs/` or the push fails on `format:check`.

## Data rules

**This repository is public. No real data belongs in it** — not in fixtures, tests, comments or the
design. Here that means more than names and addresses (`vednemesicnik.test` for the association,
`external.test` for everybody else):

- a company number (IČO) fails its check digit, and an account number fails its own or names a bank
  that does not exist;
- a postcode and a street number are ones that do not exist;
- a Drive or script ID is a word, never an ID.

**Never open `.env`.** It holds live secrets. `.env.example` documents every variable by name and
purpose — read that instead, and beware of `grep -r` from the repository root, which reads `.env`
before you can filter it out.
