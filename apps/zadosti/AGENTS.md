# AGENTS.md — Žádosti

The association's app where people ask it for something, an account on `@vednemesicnik.cz`, a
confirmation of a donation, a place in the newsroom or, not in production yet, membership, on `zadosti.vednemesicnik.cz`: `apps/zadosti` in the `cz.vednemesicnik`
workspace. It was Účty until #1585 (epic #1584, every request of the association in one app). The repository's own
guide — the layout, the host, CI, branching, releases, the workflow skills and the shared rules —
is the root [AGENTS.md](../../AGENTS.md); this file is what holds for Žádosti alone, and paths below
are relative to `apps/zadosti`. [README.md](README.md) explains what it does; the plan of how it
works, with diagrams, is [docs/product.md](docs/product.md),
[docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md).

## Where the project stands

**Built, and released as Účty, `ucty-v1.0.0` to `ucty-v1.4.0`; renamed Žádosti in #1585, whose
release is `zadosti-v1.0.0`.** The written design and the canvas were settled on
30 Nov 2026 ([docs/design-project.md](docs/design-project.md)); the decisions are in
[docs/product.md § Decisions](docs/product.md#decisions) and on the canvas page `03 K rozhodnutí`.
The work to build it is the epic [#1174](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1174),
on the board [Žádosti (8)](https://github.com/orgs/vednemesicnik/projects/8) and in the milestone
`ucty-v1.0.0`. This folder is the workspace package `zadosti`: `createZadosti`, its SQLite database,
the asset server on `packages/ui`, the applicant's form and code step at `/form/account` with the notice to the
administrator, and the administrators' sign-in, the requests' list, one request's page with
_Opravit jméno_, _Označit jako založené_ and _Zamítnout_ with the applicant's e-mail and _Poslat
znovu_, the nightly deletion of requests decided six months ago and of applications for membership past
their last day for an admission, the status API Schůzky asks
(`/api/v1/requests/status`) and the answer to Portál's question of what waits
(`/api/v1/portal/waiting`, a count per queue the person decides). Since #1586 every request has a
**kind** (`app/domain/request-kinds.ts`), each kind is a queue decided by a
Google group set in Settings, the administrator always decides the account queue, and who sees
which queue is decided in one place, `app/auth/access.server.ts`. The second kind, `donation`
(#1587), is a donor's form at `/form/donation`, open only while the kind has a group, over the flow
every form shares (`app/actions/form/code-flow.server.tsx`), and its queue and actions in
`app/actions/admin/donations/`; deciding such a request deletes it. The third, `enrolment`
(#1687), is a form at `/form/enrolment` for whoever wants to join the newsroom; the kind exists only
where `ROSTER_SOURCE_URL` and `ROSTER_SOURCE_SECRET` name Publikace's roster, and accepting one (#1688,
`app/actions/admin/enrolments/`) writes the person there through `app/roster/` before it is recorded
here. The fourth, `membership` (#1593), is a form at `/form/membership` whose code leads to an A4
declaration to print and sign, and whose upload sends it (#1801); it is behind the release gate until
#1803. Its queue and the signed declaration's own address are in `app/actions/admin/memberships/` (#1802), for
its group alone, which records an admission (#1808) or closes an application (#1806). An admission goes
through `app/membership/` and `app/google/` to the shared drive and the members' sheet, then to the applicant,
and only then is the application deleted. The host serves the app on
`zadosti.vednemesicnik.cz` with its `ZADOSTI_` variables.

## Commands

Run them here in `apps/zadosti`, or from the root as `pnpm zadosti:<name>`. `pnpm install` and
`pnpm claude:skills:link` run once at the root.

```sh
pnpm app:dev          # http://localhost:44200, restarts on change
pnpm app:start        # the same server with NODE_ENV=production and its variables
pnpm app:fake         # the app on a database in memory, http://127.0.0.1:44210/_fake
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
**The database is `DATABASE_PATH`, `./db/zadosti.sqlite` by default**; `createZadosti` applies pending
migrations from `db/migrations` before its first request, and its migrations follow the server kit's
[docs/migrations.md](../../packages/server-kit/docs/migrations.md) whole: how they are laid out
and run, that one that has run is never edited, how the SQL is written (a CUID for every row,
`TEXT` references, `ORDER BY rowid` for the order of writing), what is generated from it and how a
table is rebuilt; the
suite's `app/data/schema-conventions.server.test.ts` holds the migrated schema to them.
`remix.json` is plain JSON with the same settings as Publikace's, whose reasons are in
[apps/publikace/AGENTS.md](../publikace/AGENTS.md) § Commands.

## What the app will be

- **Remix 3 on the repository's host.** One more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the web and Publikace, with its own SQLite file
  (`/data/zadosti.sqlite`) and variables `ZADOSTI_<name>`
  ([docs/architecture.md § The stack](docs/architecture.md#the-stack-and-where-it-runs)). Refer
  to the `remix` skill (`../publikace/.agents/skills/remix/SKILL.md`, linked by
  `pnpm claude:skills:link`).
- **It draws with `packages/ui`.** `@vednemesicnik/ui` holds the design system's copy and the
  generic components ([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md), log 0101). Žádosti
  declares it as `workspace:*` and `remix` at the same version the package and Publikace do; its
  asset server, built by the server kit's `createAppAssets`, mounts the package as `ui` and
  allows its `public/**`, `ds/fonts/**` and `ds/assets/**` only. The page shell is the
  package's (`AppShell`, the panel's parts, `page-column.ts`); `app/ui/layout` and `app/ui/panel`
  put Žádosti's sections in it.
- **It runs on `packages/server-kit`.** `@vednemesicnik/server-kit` holds the server code the
  Remix apps share: the asset server's factory, the database's opening and migrating, the
  environment rule and the release gate
  ([packages/server-kit/AGENTS.md](../../packages/server-kit/AGENTS.md)). Žádosti keeps only its
  defaults (`app/assets.ts`, `app/data/database.server.ts`). The mechanism of the Google
  sign-in and the session is in the kit's `sign-in/`; Žádosti keeps its policy in `app/auth/`
  (who may sign in, the seven days, the session's keys) and its pages in `app/actions/admin/`. The
  signed envelope, the mail client, the e-mail's document with the logo and the ending every
  e-mail carries are the kit's too (`signed-envelope.server.ts`, `mail/`); what each e-mail says
  and how its body looks is Žádosti's (`app/mail/`). The policy stays here.
- **The app creates no account.** The administrator creates the user in Google's Admin console by
  hand and marks the request done; Google, not the app, delivers the first password. No password,
  no Workspace administrator's right and no Google token of any account but its own
  `zadosti.app@` ever reaches the app.
- **The app's account is for the membership register alone.** The administrator connects
  `zadosti.app@` in Settings (`app/actions/admin/settings/account/`, #1807), and an admission is
  filed as it (#1808); the mechanism is the server kit's `app-account/`, and until #1803 it exists
  only outside production. E-mails go from another account, the mailbox `zadosti@`, through the mail
  service deployed under it (`GAS_MAIL_SEND_URL`), and the app asks the membership script
  (`GAS_GROUP_MEMBERSHIP_URL`) about groups, both in the estate's signed envelope.
- **Two kinds of visitor, and other apps.** An applicant uses a public form (`/form/account`,
  `/form/donation`, `/form/enrolment`, `/form/membership`) with no sign-in and proves the contact address by a code. A decider signs in with Google on
  `AUTHORIZED_DOMAIN` and must decide at least one kind: the administrator `ADMIN_EMAIL` names,
  which the app lists at every start, or a member of a kind's group, asked of the membership
  script (`GAS_GROUP_MEMBERSHIP_URL`, optional) through the server kit. Only the administrator
  sees Settings and sets the groups there. Another app links to `/form/account?from=<app>` and asks
  `/api/v1/requests/status` with a signed envelope and a secret of its own. The manual at
  `/manual` (`static/manual/`) is a static page anybody reads, with no session.
- **States come from timestamps**, never an enum: _Neověřená_, _Čeká_, _Založeno_, _Zamítnuto_
  ([docs/product.md § States](docs/product.md#states)). A donation request is _Neověřená_ or
  _Čeká_, and gone once decided; an enrolment ends _Přijato_ or _Nepřijato_. A draft of an application
  for membership is _Neověřená_ until its signed declaration comes; an application is _Přijato_ from its row in the
  members' sheet until the e-mail goes, and then gone.

## For the workflow skills

What the repository's workflow skills read for Žádosti. Their map is the repository's
[docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm app:doctor` here, or `pnpm zadosti:<name>` from the root; CI runs them as `zadosti-*`
  (`.github/workflows/zadosti.yml`). A change in `packages/ui` or `packages/server-kit` runs the
  package's own too (`pnpm ui:<name>`, `pnpm server-kit:<name>`) and Žádosti's typecheck and suite.
- **Seeing a change** — `pnpm app:fake` (`http://127.0.0.1:44210/_fake`): the app on a
  database in memory, and the page of controls where each fake the app calls adds its switches.
  The fake Google answers _Přihlásit se přes Google_ as the administrator `ADMIN_EMAIL` names
  (`marie.horakova@vednemesicnik.test`), Jana Nováková in the account group
  `ucty-spravci@vednemesicnik.test`, Tomáš Dvořák in the donations' group
  `dary-vyrizeni@vednemesicnik.test`, Eva Králová in the enrolments' group
  `sefredakce@vednemesicnik.test`, Věra Malá in the membership applications' group
  `clenstvi-vyrizeni@vednemesicnik.test` (Marie sets each in Settings first), a member on the domain who
  is in no group, an account off the
  domain, or a return that fails, and a silent sign-in meets that account alone or an answer that
  asks for a choice; the suite signs in through the same fake. The fake mail service
  lists every e-mail it took, with its sender and Reply-To, and opens each as a mail client gets
  it (`/_fake/mail/<n>`), so the code the form sent can be read and typed in, and can be
  switched to fail as the real one does, or to answer after 2 s, so a wait can be seen; _Seed a
  waiting request_ sends the form and its code as an applicant does, so a request waits for the
  administrator without the steps by hand, and _Seed a waiting donation request_ does the same for a
  person, a sole trader and a company with ten accounts in turn, and _Seed a waiting enrolment_ for
  somebody who would join the newsroom, once the kind's group is set, and _Seed a waiting
  application for membership_ sends one with a declaration, for an adult and a minor, a PDF and a photo in turn; a
  switch makes the declarations' folder refuse a file; the fake shared drive and members' sheet show what was
  filed once the administrator connected the account, and their switch refuses or loses each write in turn;
  `/form/account?from=schuzky` opens the form as a guest from Schůzky reaches it, and the controls ask the
  status API as Schůzky would, signed with the fake app's own secret, and show the answer. A
  fake membership script answers, fails or knows no group by its switch on `/_fake`. The fake roster an
  accepted enrolment is written to is in memory: the first seeded enrolment meets nobody there, the
  second somebody who left, the third somebody of another name with its address, the fourth two
  namesakes to choose from. Its switch makes it say the roster
  has changed, refuse, or lose an answer before or after the write, and _Asks the running fake
  Publikace_ sends the calls to a `pnpm publikace:app:fake` beside it, where the accepted person then
  shows up in _Redakce_. A
  running `pnpm portal:app:fake` started with `SOURCE_URL_ZADOSTI=http://127.0.0.1:44210` asks this
  fake for its card, and Marie Horáková is the administrator in both. `pnpm app:dev` signs in
  with the real Google, which an agent cannot drive: say so and hand that check to the user.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md). They
  change in the PR that changes what they describe.
- **Manual** — [static/manual/index.html](static/manual/index.html), what applicants and the
  administrator read at `/manual`, with its screenshots in `static/manual/img/`. It changes in
  the PR that changes a screen, a step or a rule it describes: the text, and a screenshot
  retaken from `pnpm app:fake` when the screen no longer looks like it. Its Czech goes through
  `/ask-copy`.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas
  (_VDM_ZADOSTI_APP_), the shared design system, the page map with its anchors
  (`10a`) and `03 K rozhodnutí`. Screen cutter, the repository's own:
  `pnpm -s design:screen "<saved file>" 10a` from the root. Schůzky's canvas page `15` drew
  the first request; it is a starting point, not the answer.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md). Until the copywriter has
  been through a string, the Czech in the canvas and in the code is working copy.
- **Commit scopes** — `zadosti` or `zadosti/<area>`: `request`, `admin`, `settings`, `mail`, `api`,
  `data`, `jobs`, `ui`, `copy` — `feat(zadosti/request): …`. The repository's own work keeps its
  scopes.
- **Rules** — Žádosti's rules (§ Agent Rules below) and the repository's shared rules; for a migration or a new table, the server kit's
  [docs/migrations.md](../../packages/server-kit/docs/migrations.md); the `remix`
  skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `zadosti`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed
  against **the live app doing its job**, since `ucty-v1.0.0` (5 Dec 2026): an applicant asks and
  proves the address, an administrator decides, the applicant hears how it ended, and an app
  that asks the status API gets its answer.
  - **Urgent** — production is broken: an applicant cannot ask or prove the address, an
    administrator cannot sign in or decide, an e-mail does not go, or the status API fails its
    caller; the fix goes out as a hotfix;
  - **High** — it loses or corrupts data, sends a wrong e-mail, leaves a door
    [docs/security.md](docs/security.md) does not guard, or an app that calls Žádosti waits on it;
  - **Medium** — an applicant or an administrator meets it and it misleads or slows them,
    nothing waits on it;
  - **Low** — can wait: the hint _v evidenci členů_, polish, a departure from the drawing that
    misleads nobody, a second way to do what works, the shared packages' work that changes
    nothing a user sees.

  Priority decides, age breaks a tie, a real blocker still holds. The skill filing an issue sets
  Priority and Effort itself, opens it with `--label zadosti` and adds it to the board
  [Žádosti (8)](https://github.com/orgs/vednemesicnik/projects/8), which holds no priority.

  Patches and minors are not planned: a release names the next one by what it carries. Only a
  **major** is planned, as a milestone (`zadosti-v2.0.0`) that the first issue whose work needs it
  creates ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Planning a version).

  A version moves by what a release does to the applicants, the administrators and the apps that
  call the status API: a **patch** carries only fixes or only gated work; a **minor** turns on
  something new nobody has to change for; a **major** is something the administrators have to
  relearn, or an incompatible change to the status API.

- **Release gate** — `isUnreleased(environment)` from `@vednemesicnik/server-kit/environment.ts`,
  true only where
  `NODE_ENV` is `development` or `test`. It takes the environment `createZadosti` was handed,
  since nothing under `app/` reads `process.env`. Work not to be released yet is gated by it
  where it is drawn and served, and its route or action answers 404 in production.
- **Traps** — § Things that will bite you below.

## Agent Rules

Žádosti is built on the stack, the tools and the UI package of Publikace, so **Publikace's rules
bind it**, as they bind `packages/ui`. Read the one that applies before acting; the repository's
shared rules (root [AGENTS.md](../../AGENTS.md) § Agent Rules) bind Žádosti as well, and the web's
rules never apply here. When Žádosti needs a rule Publikace does not have, it gets
`.agents/rules/` of its own.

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
  commit messages and issues.** `/requests/<id>`, `/form/account?from=schuzky`, never `/zadosti`.
- **Czech on a screen is written through `` tied`…` ``** from
  `@vednemesicnik/ui/public/typography.ts`; a string that leaves the app (an e-mail subject, an
  API answer) stays plain, and the e-mails tie their own sentences with `keepOneLetterWords`.
- An issue title is a plain English sentence about the problem; `type(scope):` belongs to commits
  and PR titles.
- The terms are fixed: _žádost_, _účet_, _správce_ (the administrator), _člen spolku_,
  _šéfredaktor(ka)_, and the states _Neověřená_, _Čeká_, _Založeno_, _Zamítnuto_; for an enrolment
  _přihláška_, _zájemce_, _šéfredakce_, _soupiska_, _Přijato_, _Nepřijato_; for an application for
  membership _přihláška do spolku_, _prohlášení_, _kód přihlášky_.

## Things that will bite you

**The app never touches the account.** Creating a user, checking that an address is free and
checking membership all need a Workspace administrator's right or the membership records, which
the app does not hold (decisions 2–4). A feature that seems to need one is an `/review-idea`
question first, never a Google scope added in passing.

**The form must not tell whether an address has asked.** Until the right code is entered, the
page answers the same way whether a request from the address is waiting or not; only then does
it say _a request is already waiting_. The status API says only _waiting or not_, and since
which day, never done, declined, the name or the kind.

**A code is stored as its SHA-256 only**, never in the clear and never in a log. The code e-mail
carries the code and the apps' ending, nothing the form carried: no name, no link, no Reply-To,
so that a forged form puts nothing of the forger's into a stranger's inbox.

**A donor's data must not outlive the request.** Deciding a donation request deletes it, the
database is opened with `isErasingDeleted`, and the uploaded backups leave the kind out
(`scripts/backup-database.sh`). A new table or column that holds a donor's data goes with the
request (`ON DELETE CASCADE`) or into both deletions, and never into the notice e-mail or a log
([docs/security.md § The donors' data](docs/security.md#the-donors-data)). An enrolment's phone and
name are held to the same, but for the deletion at the decision: the form promises that an enrolment
is deleted 6 months after it, so its tables cascade and its kind stays out of the uploaded backups.

**A signed declaration is a file, not a row.** It is in the folder beside the database
(`app/data/scan-files.server.ts`), written before the transaction and removed when that fails, so
deleting an application's row leaves the file to the hourly sweep, unless the action removes it, as
closing does. Nothing under `app/` serves it without
asking the access rule first, and it goes into no e-mail and no uploaded backup.

**A route that reads its own body stays out of the form parser** (`outsideOwnBodies`), or the parser
reads the whole upload before the limits are asked.

**An e-mail goes only after the commit**, with an idempotency key; the one that ends a donation
request goes before it, since the commit deletes what it says. A mail failure keeps the
request or the decision, writes `mail_failed` into the history and never rolls anything back.
Only an e-mail to the applicant after a decision offers _Poslat znovu_; the notice to the
administrator goes once and is never repeated.

**An acceptance is Publikace's first.** The roster is written before `done_at` and before the e-mail, and
an answer that did not come is _unanswered_, never a refusal: the enrolment keeps its mark until
Publikace says what happened, and only a person finishes it (log 0187). A 4xx says that this call
wrote nothing, not that an earlier one did not.

**The status API is a contract.** Schůzky calls it; it is versioned, a field is never renamed in
place, and a change to what it takes or returns is a change in the caller too. One secret per
caller (`STATUS_SECRET_<CALLER>`), so a leaked one is replaced alone. Portál's question
(`/api/v1/portal/waiting`) is a contract too, Portál's
([apps/portal/docs/architecture.md § Sources](../portal/docs/architecture.md#sources)), with its
own secret, `SOURCE_SECRET_PORTAL`.

**One transaction at a time.** The app holds one SQLite connection, and a second `BEGIN` while
another request's transaction waits on an `await` fails, and a lone write in the meantime joins
that transaction and rolls back with it. Every write of Žádosti's stores, and of the kit's session
storage, goes through `oneAtATime(database, …)` from `@vednemesicnik/server-kit/database.server.ts`,
one queue per database. Nothing inside it waits on another call of it, nor on anything but the
database.

**A store queries through `app/data/schema.generated.ts`**, never by hand from an untyped row:
data-table's `find`, `create`, `update` and `query(…)`, and a test sets its rows up with
`database.create(<table>, …)`. `sql` is for what the builder has no words for (`ORDER BY rowid`, a
name out of two columns, counts by state, `attempts + 1`), its rows read with `readTableRows()` or
`readRow()` from the server kit's `row-reader.server.ts`. The file is written by `pnpm db:types`,
never edited.

**The typecheck reads neither SQL nor what a `create` leaves out.** After a change of the schema,
search `sql` for the column's name, and give a new required column to every `create` and `upsert`
of its table: they take a part of a row, so a missing one fails only when it runs. A row put into a
variable first is typed there (`let person: PeopleRow`), or a column it no longer has passes too.

**A comparison in `where` is a call, not an object.** `where: { created_at: { lt: … } }` passes the
typecheck and fails when it runs; `where: lt(requests.created_at, …)` is the one that works.

**`update` throws when the row is gone; `updateMany` changes nothing.** What is written after an
e-mail went (`markSent`, `markDecisionMailed`) uses `updateMany`, because a sweep may have taken the
row meanwhile.

**The app starts in `createZadosti(environment)`, and nothing under `app/` reads `process.env`.**
A variable is read in `app/environment.server.ts` (with `requiredVariable` and
`optionalVariable` from the server kit), and one that production requires is added to
`checkConfiguration` too. `createZadosti` checks the configuration before it opens anything and never listens, exits or handles a
signal: the repository's host does that, and `server.ts` is that host for Žádosti alone. A refused
configuration leaves only Žádosti's host answering 503.

**`packages/ui/ds/` is a copy of the design system, not its source.** A change goes into the
design system first and is copied there whole, for every Remix app at once, and each block of
`components/bundle.css` the refresh changed is ported by hand into the `packages/ui` component that
owns it, in the same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)). A component
that knows Žádosti's domain or routes stays in Žádosti's `app/ui/`; a generic one goes into the package.

**`oxfmt` formats Markdown too.** The pre-commit hook globs only code, so run `pnpm format` after
a change in `docs/` or the push fails on `format:check`.

**A test imports `assert` from `@vednemesicnik/server-kit/assert.ts`**,
**`css()` loses to `vdm-sr-only` on the same element**, and **a hydrated island's
`<input value>` is controlled**: Publikace's § Things that will bite you has all three.

## Data rules

**This repository is public. No real data belongs in it** — not in fixtures, tests, comments or
the design. Names and addresses are fictional, on two reserved `.test` domains:
`vednemesicnik.test` for the association (administrators, the created accounts, the notice
address) and `external.test` for everybody outside it (applicants' contact addresses). A proposed
address in a test is `petr.maly@vednemesicnik.test`, never on the real domain.

**Never open `.env`.** It will hold live secrets (the Google OAuth client, the session secret, the
mail service's secret, the status API's secrets); on Fly.io they are `fly secrets` as
`ZADOSTI_<name>`. `.env.example` documents every variable by name and purpose — read that instead,
and beware of `grep -r` from the repository root, which reads `.env` before you can filter it out.
