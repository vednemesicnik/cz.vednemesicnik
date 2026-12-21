# AGENTS.md — Schůzky

The association's app for agreeing on meeting dates, on `schuzky.vednemesicnik.cz`:
`apps/schuzky` in the `cz.vednemesicnik` workspace. The repository's own guide — the layout, the
host, CI, branching, releases, the workflow skills and the shared rules — is the root
[AGENTS.md](../../AGENTS.md); this file is what holds for Schůzky alone, and paths below are
relative to `apps/schuzky`. [README.md](README.md) explains what it does; the plan of how it
works, with diagrams, is [docs/product.md](docs/product.md),
[docs/architecture.md](docs/architecture.md), [docs/security.md](docs/security.md) and
[docs/google-workspace.md](docs/google-workspace.md).

## Where the project stands

**Built, and released as `schuzky-v1.0.0`.** The written design was settled on 5 Dec 2026, every
open question of [docs/review-2026-11-23.md](docs/review-2026-11-23.md) decided, and the canvas
carries the v1 wording ([docs/design-project.md](docs/design-project.md)). The work is the epic
[#1303](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1303), on the board
[Schůzky (6)](https://github.com/orgs/vednemesicnik/projects/6) and in the milestone
`schuzky-v1.0.0`; its sub-issues are filed in build order. This folder is the workspace package
`schuzky`: `createSchuzky`, its SQLite database, the asset server on `packages/ui`, the fake app,
the Google sign-in of domain users, the panel and Settings › _Přístup_ (administrators and
organiser groups, #1299), _Skupiny k pozvání_, the groups a meeting may invite (#1441),
_Účty Schůzek_, where an administrator connects `schuzky.app@` (#1440), as which the directory of
people and groups is read (#1441), and _Kalendář spolku_, where one picks the calendar confirmed
meetings are written into (#1442), the overview of one's meetings at `/` and the archive at `/past`
(#1353), and _Nová schůzka_ (#1350): an organiser creates a
meeting, its invitations go to the mail interface, and `/m/{key}` shows it, where an invitee on
the domain votes and sees the others' votes, unless the organiser hid them (#1351), and a guest
opens it through the personal link from the invitation, votes under a name and can have the link
sent again (#1352); the organiser can share one open link, through which a signed-in member joins
(#1371) and anybody else votes once the confirmation e-mail's link is opened (#1375); the
organiser reads every vote, reminds who has not voted and extends voting once its deadline has
passed, edits the meeting and invites more people while it votes (#1356), cancels it before its date
is confirmed (#1383) or after, together with its event (#1396), and a meeting moves
between its states through one transition table (#1354); the organiser confirms a date, which creates the event in the association's calendar first and
confirms the meeting second, and a confirmed meeting follows its event when it is moved or deleted
there (#1355); the organiser moves a confirmed meeting, and the same event with it, to another of its
proposed dates (#1381), and changes its title, description and place in the event and the meeting
alike (#1386). Until a member votes, the organiser sees what that member's calendar says of each date,
and so does everybody invited who is signed in on the domain unless the organiser hid the votes; the
voter can fill the form in by their own (#1412); while creating or editing a meeting the organiser
sees beside each date how many are free and who is busy (#1413). A guest is pointed to Žádosti to ask for
an account, and sees since when their request waits there (#1359). The background jobs run in the app's process and Settings › _Úlohy
na pozadí_ shows how (#1301); they are the morning reminders (#1428), the nightly event check, closing and deletion (#1429) and session sweep, and the hourly limit sweep. The core is built on
fakes first and the real Google adapters last (re-ordered 9 Dec 2026); the app renders its e-mails and
sends them through the mail service of `schuzky@` (#1302), events and free/busy go to the real Google
Calendar, events into the picked one (#1449), and what guests and colleagues see of an event is tried with
the real Google (#1450). The host serves it on `schuzky.vednemesicnik.cz` with its `SCHUZKY_` variables (#1297), set up for production in #1467, and every deploy asks its sign-in through the Fly origin (#1468). Portál asks it what waits for a member, and its dashboard shows the count (#1568).

## Commands

Run them here in `apps/schuzky`, or from the root as `pnpm schuzky:<name>`. `pnpm install` and
`pnpm claude:skills:link` run once at the root.

```sh
pnpm app:dev          # http://localhost:44300, restarts on change
pnpm app:start        # the same server with NODE_ENV=production and its variables
pnpm app:fake         # the app on a database in memory, http://127.0.0.1:44310/_fake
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
**The database is `DATABASE_PATH`, `./db/schuzky.sqlite` by default**; `createSchuzky` applies
pending migrations from `db/migrations` before its first request, and its migrations follow the server kit's
[docs/migrations.md](../../packages/server-kit/docs/migrations.md) whole: how they are laid out
and run, that one that has run is never edited, how the SQL is written (a CUID for every row,
`TEXT` references, `ORDER BY rowid` for the order of writing), what is generated from it and how a
table is rebuilt; `app/data/schema-conventions.server.test.ts` holds the migrated schema to them. An e-mail's idempotency key is
made once with its notice and kept as `notices.mail_key`, never made again from the row. `remix.json` is plain JSON with the same settings as Publikace's, whose reasons are
in [apps/publikace/AGENTS.md](../publikace/AGENTS.md) § Commands.

## What the app is

- **Remix 3 on the repository's host.** One more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the web, Publikace and Žádosti, with its own SQLite file
  and variables `SCHUZKY_<name>`
  ([docs/architecture.md § The stack](docs/architecture.md#the-stack)). Refer to the `remix`
  skill (`../publikace/.agents/skills/remix/SKILL.md`, linked by `pnpm claude:skills:link`).
- **It draws with `packages/ui`.** `@vednemesicnik/ui` holds the design system's copy, the
  generic components and the favicons ([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md)).
  Schůzky declares it as `workspace:*` and `remix` at the same version the packages, Publikace and
  Žádosti do; its asset server mounts the package as `ui` and allows its `public/**`, `ds/fonts/**`
  and `ds/assets/**` only.
- **It runs on `packages/server-kit`.** `@vednemesicnik/server-kit` holds the server code the
  Remix apps share: the asset server's factory, the database's opening and migrating, the
  environment rule, the release gate, the favicons' middleware, the Google sign-in and its
  sessions, the account the app works as with its token, the membership script's client, the background jobs' records and words, and the mail client with an e-mail's document, button and ending ([packages/server-kit/AGENTS.md](../../packages/server-kit/AGENTS.md)).
  Schůzky keeps only its defaults (`app/assets.ts`, `app/data/database.server.ts`) and its policy.
- **It works as its own account**, `schuzky.app@vednemesicnik.cz`: the directory, free/busy, the
  association's calendar and the groups to invite go through it
  ([docs/google-workspace.md](docs/google-workspace.md)). No person's Google token is kept.
- **Two kinds of visitor.** A member signs in with Google on the domain and sees every meeting
  they are invited to; a guest without an account votes through a personal link from the
  invitation, in that one meeting ([docs/product.md § People](docs/product.md#people)). The
  manual at `/manual` (`static/manual/`) is a static page anybody reads, with no session.

## For the workflow skills

What the repository's workflow skills read for Schůzky. Their map is the repository's
[docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm app:doctor` here, or `pnpm schuzky:<name>` from the root; CI runs them as `schuzky-*`
  (`.github/workflows/schuzky.yml`). A change in `packages/ui` or `packages/server-kit` runs the
  package's own too (`pnpm ui:<name>`, `pnpm server-kit:<name>`) and Schůzky's typecheck and
  suite.
- **Seeing a change** — `pnpm app:fake` (`http://127.0.0.1:44310/_fake`): the app on a database
  in memory, and the page of controls where each fake the app calls has its switches: the Google
  sign-in (who comes back, or a failed return, and what a silent sign-in meets at Google), the consent for the app's account (the expected account, another, a missing
  permission, a cancelled or a failed consent, and Google no longer accepting the token), the membership script (its groups, `unavailable`,
  `unknown-group`), the directory (its people and groups, one of them closed and one with it inside, which
  may be invited at the start, an answer after 4 seconds, `unavailable`), the mail service (each e-mail it took with its sender and Reply-To, opened as a mail client gets it, or
  every e-mail failing), the calendars shared with the app's account (each to make changes, to see only or
  not at all, with or without Meet, renamed, none shared, an answer after 4 seconds, `unavailable`, and whether a date
  can be confirmed before a calendar is picked, as it can at the start) and the calendar (its
  events with their texts, _an hour later_, _a day later_, _rename by hand_ and _delete_, and an insert, a change, a strip or a delete that is refused,
  loses its answer, never arrives or finds the calendar unavailable; and everybody's own calendar:
  busy times, whether it is shared, and free/busy that answers after 5 seconds. Every change there
  also forgets what the app remembers of free/busy), and Žádosti (a request that waits since a day, none,
  or no answer, and whom the app asked about), Portál (how its fake asks this one), and the background jobs (each runs at once as its
  schedule would, also as if some days later, and can be made to fail; two failures in a row show the banner). Marie Horáková (`marie.horakova@vednemesicnik.test`) is the first
  administrator; to create a meeting she lists _Výbor spolku_ in Settings, and its member signs in
  as the organiser. _Skupiny k pozvání_ takes a group only once she has connected the app's account. The fake app listens on 127.0.0.1 alone. `pnpm app:dev` will sign in with the real Google,
  which an agent cannot drive: say so and hand that check to the user.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md), [docs/security.md](docs/security.md) and
  [docs/google-workspace.md](docs/google-workspace.md). They change in the PR that changes what
  they describe. [docs/review-2026-11-23.md](docs/review-2026-11-23.md) is a dated reading: only
  its resolutions move.
- **Manual** — [static/manual/index.html](static/manual/index.html), what invitees, guests,
  organisers and administrators read at `/manual`, with its screenshots in `static/manual/img/`.
  It changes in the PR that changes a screen, a step or a rule it describes: the text, and a
  screenshot retaken from `pnpm app:fake` when the screen no longer looks like it. Its Czech goes
  through `/ask-copy`.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas
  (_Schůzky._), the shared design system, the page map with its anchors (`13a`) and
  `03 K rozhodnutí`. The pages follow Publikace's conventions (`.sec`, `.dec`, `.anno`), so its
  screen cutter reads them: `pnpm publikace:design:screen "<saved file>" 13a` from the root. Where
  the canvas drew again what Publikace or Žádosti has settled (Settings, the background jobs, the
  app account, the e-mails), the settled answer is the starting point.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md). Until the copywriter has
  been through a string, the Czech in the canvas and in the code is working copy.
- **Commit scopes** — `schuzky` or `schuzky/<area>`: `meetings`, `vote`, `results`, `settings`,
  `auth`, `calendar`, `mail`, `jobs`, `data`, `ui`, `copy` — `feat(schuzky/vote): …`. The
  repository's own work keeps its scopes.
- **Rules** — Schůzky's rules (§ Agent Rules below) and the repository's shared rules; for a migration or a new table, the server kit's
  [docs/migrations.md](../../packages/server-kit/docs/migrations.md); the
  `remix` skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `schuzky`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed
  against **the live app doing its job**, since `schuzky-v1.0.0`: an organiser creates a meeting
  and confirms a date into the association's calendar, the invited vote, and the e-mails reach
  them.
  - **Urgent** — production is broken: a member cannot sign in, an invitee cannot vote, a date
    cannot be confirmed, or an e-mail does not go; the fix goes out as a hotfix;
  - **High** — it loses or corrupts data, sends a wrong e-mail, writes a wrong event, or leaves a
    door [docs/security.md](docs/security.md) does not guard;
  - **Medium** — an organiser, an invitee or an administrator meets it and it misleads or slows
    them, nothing waits on it;
  - **Low** — can wait: polish, a departure from the drawing that misleads nobody, a second way to
    do what works.

  Priority decides, age breaks a tie, a real blocker still holds. The skill filing an issue sets
  Priority and Effort itself, opens it with `--label schuzky` and adds it to the board
  [Schůzky (6)](https://github.com/orgs/vednemesicnik/projects/6), which holds no priority.

  A version moves as Žádosti's does: a **patch** carries only fixes or only gated work, a **minor**
  turns on something new nobody has to change for, a **major** is something its users have to
  relearn. Patches and minors are not planned: a release names the next one by what it carries.
  Only a major is planned, as a milestone (`schuzky-v2.0.0`) that the first issue whose work needs
  it creates ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Planning a version).

- **Release gate** — `isUnreleased(environment)` from `@vednemesicnik/server-kit/environment.ts`,
  re-exported by `app/environment.server.ts`, true only where `NODE_ENV` is `development` or
  `test`. It takes the environment `createSchuzky` was handed, since nothing under `app/` reads
  `process.env`. Work not to be released yet is gated by it where it is drawn and served, and its
  route or action answers 404 in production.
- **Traps** — § Things that will bite you below.

## Agent Rules

Schůzky is built on the stack, the tools and the UI package of Publikace, so **Publikace's rules
bind it**, as they bind `packages/ui` and Žádosti. Read the one that applies before acting; the
repository's shared rules (root [AGENTS.md](../../AGENTS.md) § Agent Rules) bind Schůzky as well,
and the web's rules never apply here. When Schůzky needs a rule Publikace does not have, it gets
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
  commit messages and issues.** `/m/{key}`, never `/schuzka/{klic}`.
- **Czech on a screen is written through `` tied`…` ``** from
  `@vednemesicnik/ui/public/typography.ts`; a string that leaves the app (an e-mail subject, a
  calendar event) stays plain, and the e-mails tie their own sentences with `keepOneLetterWords`.
- An issue title is a plain English sentence about the problem; `type(scope):` belongs to commits
  and PR titles.
- The terms are fixed ([docs/copy-context.md](docs/copy-context.md) § Termíny): _schůzka_ (never
  _událost_), _termín_, _hlas_, the three choices _Můžu_, _Když to bude nutné_, _Nemůžu_ exactly
  so, _pozvaný_, _organizátor_ (never _organizátorka_), _host_, _správce_.

## Things that will bite you

**The app starts in `createSchuzky(environment)`, and nothing under `app/` reads `process.env`.**
A variable is read in `app/environment.server.ts` (with `requiredVariable` and
`optionalVariable` from the server kit), and one that production requires is added to
`checkConfiguration` too. `createSchuzky` checks the configuration before it opens anything and
never listens, exits or handles a signal: the repository's host does that, and `server.ts` is
that host for Schůzky alone.

**One transaction at a time.** The app holds one SQLite connection, and a second `BEGIN` while
another request's transaction waits on an `await` fails, and a lone write in the meantime joins
that transaction and rolls back with it. Every write of Schůzky's stores goes through
`oneAtATime(database, …)` from `@vednemesicnik/server-kit/database.server.ts`, one queue per
database. Nothing inside it waits on another call of it, nor on anything but the database.

**A store queries through `app/data/schema.generated.ts`**, never by hand from an untyped row:
data-table's `find`, `create`, `update` and `query(…)`, and a test sets its rows up with
`database.create(<table>, …)`. `sql` is for what the builder has no words for (`ORDER BY rowid`,
`NOT EXISTS`), its rows read with `readTableRows()` or `readRow()` from the server kit's
`row-reader.server.ts`. The file is written by `pnpm db:types`, never edited. The server kit
reads its own tables (sessions, limits, job runs, the app's account) untyped until #1624.

**The typecheck reads neither SQL nor what a `create` leaves out.** After a change of the schema,
search `sql` for the column's name, and give a new required column to every `create` and `upsert`
of its table: they take a part of a row, so a missing one fails only when it runs. A row put into a
variable first is typed there (`let row: AssociationCalendarRow`), or a column it no longer has
passes too.

**A table keyed by something else than `id` is read by an object**: `find(meetings, { key })`,
`find(people, { email })`, and the same for `update` and `delete`. A bare string is for the tables
whose key is `id`.

**A test's stored boolean is `true`, not `1`.** `assert` compares values of any type, so an
`assert.equal(event.is_moved, 1)` passes the typecheck and fails when it runs.

**A comparison in `where` is a call, not an object.** `where: { created_at: { lt: … } }` passes the
typecheck and fails when it runs; `where: lt(meetings.created_at, …)` is the one that works.

**A left join's columns are typed as never `null`**, so one stays in SQL and `readRow()` reads it.

**`updateMany` and `deleteMany` refuse an empty `where`**, as `where: {}` is, and only when they run.
A condition that every row happens to meet is not refused.

**`update` throws when the row is gone; `updateMany` changes nothing.** What may meet a row a job or
another request has taken meanwhile uses `updateMany`.

**No design-system class is written by hand, from the first screen.** The lint rule
`vdm/no-design-system-class` fails on one: a screen draws the design system through
`packages/ui`, and a part the package lacks (a field, the vote tile) is added there in the change
that needs it.

**`packages/ui/ds/` is a copy of the design system, not its source.** A change goes into the
design system first and is copied there whole, for every Remix app at once, and each block of
`components/bundle.css` the refresh changed is ported by hand into the `packages/ui` component that
owns it, in the same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md)). A component
that knows Schůzky's domain or routes stays in Schůzky's `app/ui/`; a generic one goes into the
package.

**`oxfmt` formats Markdown too.** The pre-commit hook globs only code, so run `pnpm format` after
a change in `docs/` or the push fails on `format:check`.

**A test imports `assert` from `@vednemesicnik/server-kit/assert.ts`**,
**`css()` loses to `vdm-sr-only` on the same element**, and **a hydrated island's
`<input value>` is controlled**: Publikace's § Things that will bite you has all three.

## Data rules

**This repository is public. No real data belongs in it** — not in fixtures, tests, comments or
the design. Names and addresses are fictional, on two reserved `.test` domains:
`vednemesicnik.test` for the association (organisers, invited members, groups, the app's own
accounts in tests) and `external.test` for everybody outside it (guests).

**Never open `.env`.** It will hold live secrets (the Google OAuth client, the token key, the
session secret, the scripts' secrets); on Fly.io they are `fly secrets` as `SCHUZKY_<name>`.
`.env.example` documents every variable by name and purpose — read that instead, and beware of
`grep -r` from the repository root, which reads `.env` before you can filter it out.
