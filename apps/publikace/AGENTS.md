# AGENTS.md — Publikace

The magazine's publishing app on `publikace.vednemesicnik.cz`: `apps/publikace` in the
`cz.vednemesicnik` workspace. The repository's own guide — the layout, the host, CI, branching,
releases, the workflow skills and the shared rules — is the root [AGENTS.md](../../AGENTS.md);
this file is what holds for Publikace alone, and paths below are relative to `apps/publikace`.

**Its history before the move** stays in
[vednemesicnik/cz.vednemesicnik.publikace](https://github.com/vednemesicnik/cz.vednemesicnik.publikace),
read-only once archived: the closed issues and every PR. `cz.vednemesicnik.publikace#N` in a file
or a commit message points there. The issues still open on 26 Nov 2026 were transferred here with
new numbers (#79 is #1082); the commits came along with their history. [README.md](README.md) explains
what it does; this file is about working in it without breaking something expensive. The plan of
how it works, with diagrams, is [docs/product.md](docs/product.md),
[docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md); what still
disagrees is in [docs/review-2026-11-24.md](docs/review-2026-11-24.md).

## Where the project stands

**The first screens on a finished design.** The app is drawn in the design canvas
([docs/design-project.md](docs/design-project.md)) and the open decisions are on its page
`03 K rozhodnutí`. Built so far, on Remix 3 with a SQLite database that migrates on startup:
Google sign-in and Přístup in `/settings` with the `publikace.app@` account, the issues (`/`,
`/issues/new`, `/issues/{name}`) with their folders on Drive, and the newsroom's link, whose
public page `/l/{key}/article` creates an article with its Doc and mails its authors, and the
handover to proofreading in the issue detail, which the proofreaders hear of in one digest a
morning, and the page `/proofreading`, where they sign in to take a text, give it back, and mark
its final version: a PDF in the article folder and one clause per author, which
`SCRIPT__Publication__Article_Approvals` claims through `/api/v1/approvals`, mails to the
author and reads the reply to, so that one not exactly „Souhlasím“ reaches _Ke kontrole_ beside
the artworks' (cz.vednemesicnik.publikace#89); the article's row in the issue detail opens to each author's clause, and
_Poslat žádost znovu_ hands one back to the job under a new Mailer key (cz.vednemesicnik.publikace#92); once the job took the
clauses and before every author agreed, _Označit novou finální verzi…_ in the row's „⋯“ puts a new
PDF and new requests in place of the old ones, which stop counting (cz.vednemesicnik.publikace#90); and once every author
agreed, a revision of the Doc after its PDF, which the issue detail asks Drive about once it stands,
makes the article _Upraveno po schválení_ with _Označit novou verzi…_ in its row (cz.vednemesicnik.publikace#101); and an
issue closed from either „⋯“, which takes its links from the newsroom and its articles from the
jobs, and reopened with the same links (cz.vednemesicnik.publikace#106); and the record, an issue's row in the Registr and
its Evidence in the scripts' columns, rewritten by a queue in the app's process every 30 s after
the database changes and in full once a day, with _Otevřít Evidenci_ in the issue's „⋯“ (cz.vednemesicnik.publikace#111); and the print folder, which
`SCRIPT__Publication__Print_Handoff` fills with the approved texts and the artworks with consent
through `/api/v1/print-handoff`, and which the issue detail's _Podklady pro tisk_ says the fill of
(cz.vednemesicnik.publikace#110); and a reply in _Ke kontrole_ answered from its card, which the Mailer sends inside the
thread of the request and which puts the provider or the author on the move until they write
again (cz.vednemesicnik.publikace#31); and Nastavení › _Soubory na Disku_, which links the issues folder, the Registr and
the article template from the deployment's IDs and says when no Registr is written (cz.vednemesicnik.publikace#116); and an
issue's artwork groups, which the editors-in-chief create in its detail and whose link uploads
like an article's, its batches going to _Ke kontrole_, the record and the print folder (cz.vednemesicnik.publikace#133); and
_Přejmenovat vydání…_ and _Odebrat vydání…_ in an issue's „⋯“, which rename its folder and every
`_meta.json` in it, or bin an empty issue's folder and free its name (cz.vednemesicnik.publikace#151); and
_Přejmenovat článek…_ and _Upravit autory…_ in an article's „⋯“, which rename its Doc, folder and
`_meta.json`, or correct its authors there and in the database, a welcome going to each new
address before the final version and a corrected request after it (cz.vednemesicnik.publikace#152); and
_Odebrat článek…_ in an article's „⋯“, which bins its folder, and _Zahodit dávku_ also after its
request went (cz.vednemesicnik.publikace#153); and _Upravit název a poznámku…_ and _Odebrat skupinu…_ in a group's „⋯“,
which rename its folder and `_meta.json` or save a note alone, or bin a group without artworks
(cz.vednemesicnik.publikace#154); and the comment digest's API, through which `SCRIPT__Publication__Article_Comments` claims
the articles of the open issues with their authors and how far each was told of, and reports the
e-mails the Mailer confirmed, which _Připomínky ke článkům_ in `/settings/jobs` shows (cz.vednemesicnik.publikace#170), and
the job itself, which reads each Doc's new comments, replies and suggestions and mails each author
one digest (cz.vednemesicnik.publikace#186); and the newsroom's roster at `/newsroom`, which the
editors-in-chief keep (#1652), with its roles, which an administrator keeps (#1706), and which
proposes whoever sent an article or artworks and is not on it (#1590), or is outside the newsroom
and sent something after they left (#1680), and which takes the enrolments accepted in Žádosti
through `/api/v1/zadosti/enrolment/…` (#1686).
The app runs on `publikace.vednemesicnik.cz`, and the background jobs still read the sheets,
except the artwork reply check, the article approvals, the print folder and the comment digest, which go
through the app's API, and the proofreaders' digest and the activity question (#1733, still behind the
release gate), which the app runs itself (#1596). Their runs
`/settings/jobs` shows, with a banner over every screen once two in a row failed (once, for the
digest). What the app does on Drive and through the Mailer
is tried against the real services by hand, as
[docs/real-drive-round-trip.md](docs/real-drive-round-trip.md) lays out, before the scripts are
switched off. Beside it sits the setup shared with `cz.vednemesicnik` and
`cz.vednemesicnik.billing`: the workflow skills, the agent rules, the designer agent, the PR and
issue templates, CI and the hooks.

## Commands

Run them here in `apps/publikace`, or from the repository root as `pnpm publikace:<name>`
(`pnpm publikace:test`). `pnpm install` and `pnpm claude:skills:link` (the skill links, the Remix
skill) run once at the root.

```sh
pnpm app:dev          # http://localhost:44100, restarts on change
pnpm app:start        # the same server with NODE_ENV=production
pnpm app:fake         # the app on a fake Drive, Mailer and database, http://127.0.0.1:44110/_fake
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

**Node 26 or newer is required**, as in billing: the app uses `Temporal`, `node:sqlite` and
the runtime's own TypeScript stripping (`node scripts/….ts` runs without a build step).

**The database is `DATABASE_PATH`, `./db/publikace.sqlite` by default.** `createPublikace`
applies pending migrations from `db/migrations` before its first request, and `pnpm db:*` reads the same
directory through `remix db`, configured in `remix.json`. A migration that has run is never
edited; the journal keeps its checksum and both refuse a database whose history changed.
The server kit's [docs/migrations.md](../../packages/server-kit/docs/migrations.md) binds
Publikace whole: the layout, the commands, how the SQL is written (a CUID for every row, `TEXT`
references, `ORDER BY rowid` for the order of writing) and how a table is rebuilt;
[docs/migrations.md](docs/migrations.md) keeps only Publikace's defaults.

**`remix.json` is plain JSON, so its reasons live here.** The default `filename` under `db` is
the file `app/data/database.server.ts` opens, so `remix db` and the running app agree unless
`DATABASE_PATH` points both elsewhere. `doctor.strict` is what makes a warning fail
`pnpm app:doctor`; set in the file rather than as `--strict` in the script, a bare
`remix doctor` answers what the hook and CI answer, and `--no-strict` is the escape for one run.
`test.exclude` replaces the runner's default rather than extending it, so it names
`node_modules/**` again, and `tmp/**` keeps a probe named `*.test.ts` out of the suite.

Publikace is `apps/publikace` in the `cz.vednemesicnik` workspace. The root
[lefthook.yaml](../../lefthook.yaml) runs lint and format on commit, and lint, format,
typecheck, the suite and doctor on push, for Publikace's files. The root `postinstall` writes
the hooks by running `lefthook install`, and the root
[pnpm-workspace.yaml](../../pnpm-workspace.yaml) refuses lefthook's own install script. A clone
whose hooks never fire had its install scripts skipped: `pnpm lefthook:install` at the root is
the fix. [publikace.yml](../../.github/workflows/publikace.yml) runs `publikace-lint`,
`publikace-format`, `publikace-typecheck`, `publikace-test` and `publikace-doctor` on every PR
that touches Publikace, and the `branch-protection` ruleset requires them. Releases are the
repository's; Publikace's versions are its tags `publikace-vX.Y.Z`. See
[docs/branching-model.md](docs/branching-model.md).

## What the app will be

- **Remix 3 on Fly.io, the stack of Fakturace.** Node 26, `node:sqlite`, one more host behind
  the repository's front server in the Fly app `cz-vednemesicnik`, its own SQLite file on that
  machine's volume, and the same patterns for the repository, migrations and backups
  ([docs/architecture.md](docs/architecture.md#the-stack-and-where-it-runs)). Refer to
  `./.agents/skills/remix/SKILL.md` (the `remix` skill) once the root's `pnpm claude:skills:link` has copied
  it.
- **The app's SQLite database is the source of truth** for issues, articles, editorial clauses,
  artworks and their groups, consent states, shared links, job runs and the newsroom's roster. The
  editors-in-chief only ever looked at the scripts' sheets, and the one thing done in them by hand,
  verifying a consent the scripts could not read, is the app's _Ke kontrole_.
- **The Registr and each issue's Evidence stay, as a record the app writes and never reads.**
  They are where a licence is looked up, in the same columns for every issue, old or new. The
  app's Registr is a spreadsheet of its own, `Registr` in the root of the shared drive
  _Publikace_, outside the issues folder and its link share; the scripts keep theirs for the
  issues made before the app, so until the cutover a licence is looked up in the Registr of the
  issue's flow. Each write puts the app's whole list there from one database, so a local app
  writes the `Registr` in the root of _Publikace (test)_ instead, never this one. The
  app writes the database first and the sheet after it, from a queue that retries, so a sheet
  that does not answer delays the record and blocks nothing; a nightly rewrite from the database
  mends whatever the queue missed. Only `publikace.app@` may edit them, people read them, and
  neither the app nor a script reads them back: a hand edit would vanish unseen. _Podklady_ for
  the graphic designer stays a sheet too, filled by its job.
- **Drive holds the files, Gmail holds the proof.** Folders, article Docs, the PDFs of final
  versions, artworks and licences stay on Drive; a consent is the archived e-mail conversation.
  The database keeps their IDs and links, never their content. A new issue is a database row
  first and keeps each folder's ID as it is created, so an issue that Drive stopped halfway is
  _Nedokončené_ and _Dokončit vydání_ adds only what is missing. When Drive fails at the issue
  folder itself, the row is removed in the same request: nothing exists, and the issue can be
  created again under any name. Every other action is all or nothing (`11c`): when Drive fails
  midway, what that one attempt created goes to the shared drive's bin, found by the IDs it
  stored and the attempt's key on each file, never by a name. The app deletes nothing for good but a
  person taken off the newsroom's roster on their request (`16i`) and its own expired records, never touches what a person made
  or moved, and never recreates a folder somebody removed: it marks it missing, shows it to the
  editors-in-chief, and a link page that needs it accepts nothing until it is back. An e-mail goes only after the action is committed, because a sent one
  cannot be taken back.
- **Two accounts, as `web.app@` in `cz.vednemesicnik`.** `publikace@vednemesicnik.cz` is a mailbox
  and nothing else: it runs the deployments of `SCRIPT__Mail__Send` and `SCRIPT__Mail__Reply_Check`.
  `publikace.app@vednemesicnik.cz` runs everything else and is a Content manager of the shared
  drive _Publikace_, where every new issue lives, and a member of no other shared drive but the
  test one a local app tries Drive against (_Publikace (test)_, fictional data only), because
  it holds the full `drive` scope. Files on a shared drive belong to the drive, not to an account.
  The article template is the one exception: `TEMPLATE__Publication__Article` lives in
  `publikace.app@`'s own _Můj disk → Templates_, beside _Scripts_ for its standalone projects.
  It is a Doc without code. On the shared drive every member who writes could change or bin it,
  while there only that account edits it and the app copies it as its owner. The names on that
  drive are English, as the scripts' are, because nobody but that account reads them. The
  scripts' template stays in `publikace@`'s drive until the switch.
- **Three kinds of visitor.** Editors-in-chief sign in with Google, for seven days from the sign-in:
  an account on the domain `AUTHORIZED_DOMAIN` names, listed by name in Settings or a member of
  a Google group listed there. A group is shown by its name from Google Workspace with its address
  under it, or by its address alone while the service has not named it; the name decides nothing.
  Group membership is asked of `SCRIPT__Auth__Group_Membership`,
  re-checked every ten minutes, and an unreachable service denies without remembering the
  denial. Only an administrator, always a named account and never a group, changes who may sign
  in; the first one comes from `INITIAL_ADMIN_EMAIL`, read only while the list has no named
  account. Proofreaders sign in the same way: the account that is the address in Nastavení ›
  Korektura, or a member of that group, checked as a group in Přístup is. The address the morning
  digest goes to is who may act on it, so there is no second list. They see only `/proofreading`,
  across every open issue, and every screen of the editors-in-chief refuses them with 403
  (`10d`); a person may be both. Everybody else arrives through a shared link that can do one thing in one issue
  (`/l/{key}/article`, `/l/{key}/artworks`) and can be revoked, or through a signed one that gives one
  answer for one person to the activity question (`/l/{token}/activity`, still behind the release gate) and
  expires. The manual at `/manual` is the one page anybody reads without either: static, with no session
  and no data.
- **The background jobs in Apps Script talk to the app.** The comment digest
  (`SCRIPT__Publication__Article_Comments`, which reads the Docs' comments and suggestions and mails
  the authors), the print folder (`SCRIPT__Publication__Print_Handoff`, which copies what is approved into
  `_Podklady_pro_tisk` and keeps no state of its own), the artwork reply check
  (`SCRIPT__Publication__Artwork_Replies`, the first of them) and the article approvals
  (`SCRIPT__Publication__Article_Approvals`, which sends the final versions and reads the replies)
  run as `publikace.app@`
  on their triggers and read and write through the app's API instead of the sheets. They report
  every run to the app with the interval of their trigger, and the app shows the last one and can
  start one once through the script's `doPost` (_Spustit teď_), signed with that project's secret;
  a run started by hand is told apart by the start key its claim carries. Apps Script picks the minute a trigger fires, so a
  next run the app shows is an estimate, never a promise. The app reaches Gmail only through the
  Mailer and the reply check, never with a token of its own. A job the app replaces stays on the
  sheets beside the one that talks to the app, each with its own issues, until no issue made
  before the app is open: `SCRIPT__Publication__Approval_Send` under `publikace@` keeps sending
  the old issues' clauses, `Artwork_Upload` keeps reading their artworks' replies,
  `Designer_Handoff` keeps filling the print folders, and `Comment_Digest` keeps telling the
  authors of the issues on the Registr's _Vydání_ of new comments.
- **The proofreaders' morning digest runs in the app's process**, at 7:00 by the server kit's job
  runner (log 0192). A job of the app's own is an entry of `APP_JOBS` in `app/domain/jobs.ts` and its
  work in `app/jobs/`, composed in `app/jobs/app-job-runner.server.ts`. It has to bear being cut off
  halfway and made up for later, waits for nothing on the network inside a transaction, and in
  production every run of it is measured. One not released yet stands in `released-jobs.server.ts`, which
  keeps it from running and from every screen in production.
- **The Doc carries only the text; the app carries every state.** Nothing goes into an article
  Doc: no menu, no link, no add-on. A bound script in a template is copied into every Doc and asks
  each person to authorize it in each one, so the steps on an article (the handover, taking and
  cancelling proofreading) are the app's, on its own screens. `SCRIPT__Publication__Article_Approve`,
  bound to the scripts' template, serves the issues made before the app and is never changed
  for it.
- **The link to a Doc is the right to edit it.** The issues folder on the shared drive is shared
  as _Každý, kdo má odkaz · Přispěvatel_ (an editor, in a shared drive’s words), and the drive allows people outside the organisation, so every
  issue, article folder and Doc inherits it, as on _Redakce_. Authors outside the domain edit
  through the link; nothing in the app or the scripts shares a file with a person. Closing an
  issue therefore revokes nothing, the print folder included: only a Manager of the shared drive
  can make a folder limited and cut the inherited grant, and `publikace.app@` stays a Content
  manager.

## For the workflow skills

What the repository's workflow skills (`/plan-issue`, `/implement-issue`, `/ship-issue`,
`/next-issue`, `/discover-idea`, `/review-idea`, `/ask-design`, `/ask-copy`) read for Publikace.
Their map is the repository's [docs/\_workflow-skills.md](../../docs/_workflow-skills.md).

- **Gates** — `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm app:doctor` here, or `pnpm publikace:<name>` from the root. CI runs them as
  `publikace-*`, and the pre-push hook runs all five when the push touches Publikace. A change
  in `packages/ui` or `packages/server-kit` runs the package's own too: `pnpm ui:<name>` or
  `pnpm server-kit:<name>` (`lint`, `format:check`, `typecheck`, `test`) from the root, `ui-*` and
  `server-kit-*` in CI.
- **Seeing a change** — `pnpm app:fake` (`http://127.0.0.1:44110/_fake`): the app on a fake
  Drive, Mailer and database, no Google, and the page that switches its states. `pnpm app:dev`
  (`http://localhost:44100`) needs the Google sign-in, which an agent cannot drive: say so and
  hand that check to the user.
- **Written design** — [docs/product.md](docs/product.md),
  [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md), and
  the dated readings of them, [docs/review-2026-11-24.md](docs/review-2026-11-24.md), whose
  findings carry an ID and a _Resolution_. The documents change in the PR that changes what they
  describe.
- **Manual** — [static/manual/index.html](static/manual/index.html), what editors and
  proofreaders read at `/manual`, with its screenshots in `static/manual/img/`. It changes in the
  PR that changes a screen, a step or a rule it describes: the text, and a screenshot retaken
  from `pnpm app:fake` when the screen no longer looks like it. Its Czech goes through
  `/ask-copy`.
- **Design project** — [docs/design-project.md](docs/design-project.md): the canvas
  (_VDM_PUBLIKACE_APP_) and the shared design system artifacts, the page map, the source of truth
  of the states (`01 Stavy a souhlasy`) and the `questions/` index. Screen cutter, the
  repository's own: `pnpm -s design:screen "<saved file>" <id>` from the root, or with `-w` here;
  a relative path is read from the folder it was typed in.
- **Copy context** — [docs/copy-context.md](docs/copy-context.md). Every Czech string on a
  screen is written through `` tied`…` `` (§ House style); the screens are under
  `app/actions/` and `app/ui/`, and the generic components' few words in `packages/ui/`.
- **Commit scopes** — `publikace` or `publikace/<area>`, the areas as used so far: `issues`,
  `articles`, `artworks`, `links`, `review`, `settings`, `ui`, `data`, `jobs`, `mail`,
  `proofreading`, `copy` — `feat(publikace/issues): …`. The repository's own work keeps its
  scopes (`agents`, `skills`, `docs`).
- **Rules** — Publikace's rules (§ Agent Rules below) and the repository's shared rules; for a migration or a new table, the server kit's
  [docs/migrations.md](../../packages/server-kit/docs/migrations.md); the
  `remix` skill and `modern-web-guidance`.
- **Issue weighing** — the organisation's **Priority** on every issue labelled `publikace`
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Priority and effort), weighed
  against **the newsroom's move to the app**: new issues are created in the app instead of
  through the scripts, once the round trip against the real Drive has passed locally and in
  production ([docs/product.md](docs/product.md) § Old issues and the cutover). The scripts
  that serve the older issues run until none of them is open; that is the cutover, and nothing
  is weighed against it:
  - **Urgent** — production is broken: the newsroom cannot do its work in the app or the jobs
    fail against it, and the fix goes out as a hotfix;
  - **High** — the move needs it now: without it the app cannot do its job for the newsroom,
    loses or corrupts data, sends a wrong e-mail, leaves a door
    [docs/security.md](docs/security.md) does not guard, or keeps the newsroom from moving;
  - **Medium** — needed for the move, not yet blocking;
  - **Low** — can wait: polish, a departure from the drawing that misleads nobody, a
    convenience, a second way to do something that already works. Would the newsroom move to
    the app without it? If yes, it is Low.

  Once the newsroom has moved, this guide names what Priority is weighed against next.

  Priority decides, age breaks a tie, and a real blocker still holds. The skill filing an issue
  sets its Priority and Effort itself and adds it to the board, the org project **Publikace**
  ([number 7](https://github.com/orgs/vednemesicnik/projects/7)), which holds no priority: its
  own `Priority` field (P1–P3) is retired.

  Patches and minors are not planned: a release names the next one by what it carries. Only a
  **major** is planned, as a milestone (`publikace-v2.0.0`) that the first issue whose work
  needs it creates ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Planning a
  version). Its issues join it whatever their Priority, and its work waits behind the gate.

  A version moves ([docs/\_branching-model.md](../../docs/_branching-model.md) § Versions) by
  what the release does to the newsroom and the Apps Script jobs: a **patch** carries only fixes
  or only gated work; a **minor** turns at least one new thing on that neither the newsroom nor
  the jobs must change for; a **major** is something the newsroom has to relearn, an
  incompatible change to the API the jobs call, or a data migration that needs somebody to act.

- **Release gate** — `isUnreleased(environment)` from `@vednemesicnik/server-kit/environment.ts`,
  true only where `isProduction()` is false (`NODE_ENV` `development` or `test`); it takes the
  environment the app was handed, since nothing under `app/` reads `process.env` (log 0102). The
  one call that hides unreleased work in production and makes its route or action answer 404
  ([docs/\_branching-model.md](../../docs/_branching-model.md) § Unreleased work behind a gate).

- **Traps** — § Things that will bite you below; above all: an applied migration is never
  edited (the journal keeps its checksum and refuses a changed history), and `oxfmt` formats
  Markdown while the pre-commit hook globs only code, so run `pnpm format` after a docs change or
  the push fails on `format:check`.

## Agent Rules

Mandatory conventions for Publikace's code. Read the relevant rule file before acting. They bind
`apps/publikace` and the UI package it draws with, `packages/ui`
([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md)); the repository's shared rules are
in the root [AGENTS.md](../../AGENTS.md) § Agent Rules and bind Publikace as well, and the web's
rules never apply here.

- **Comments** — whenever a comment is written or edited: `.agents/rules/comments/RULE.md`.
- **One Topic per File** — adding an action to a controller, or a function or tests to a file that has
  some: `.agents/rules/one-topic-per-file/RULE.md`.
- **Component Files** — creating a component in `app/ui/` or `packages/ui/`:
  `.agents/rules/component-files/RULE.md`.
- **Component API** — designing a component's props and parts, or writing a design system's
  `vdm-*` class: `.agents/rules/component-api/RULE.md`.
- **Test Mocks** — a spy on a shared method: `.agents/rules/test-mocks/RULE.md`.
- **Layout Mechanism** — choosing `display` or an element over another: `.agents/rules/layout/RULE.md`.
- **No Layout Shift** — rendering a piece conditionally, aligning a row whose items change height,
  or adding media: `.agents/rules/no-layout-shift/RULE.md`.
- **CSS Before JS** — an island or mixin that changes how something looks or moves with state, or
  reviewing such a diff: `.agents/rules/css-before-js/RULE.md`.

## House style

- `let` inside function bodies, `const` only for module-level constants (as in billing).
- Comments explain the code **as it stands** — never what it used to be.
- A boolean carries a prefix that makes it a question — `is`, `has`, `can`, `keeps`.
- `type` by default; `interface` only where it is required or brings something, such as merging
  into Remix's `RouterTypes`, with a comment saying why. No linter enforces it.
- **Czech in anything a user reads; English in code, identifiers, URL paths, query parameters,
  commit messages and issues.** `/issues/new`, `?state=all`, never `/vydani/nove`.
- **The app's Czech on a screen is written through `` tied`…` ``** from
  `@vednemesicnik/ui/public/typography.ts`, which keeps _v, s, k, z, o, u, a, i_ with the next
  word and puts a `${value}` a person typed in as typed. A string that leaves the app (a Drive
  name, an e-mail subject, a sheet cell, an API answer) stays plain; the e-mails tie their own
  sentences with `keepOneLetterWords`. `app/actions/typography.test.ts` sweeps the main pages for
  a word left untied.
- An issue title is a plain English sentence about the problem, never a `type(scope):` subject.
  That form belongs to commits and PR titles, because the squash turns a PR title into a commit
  on `dev`.
- Before an issue is filed, three questions decide it
  ([docs/\_workflow-skills.md](../../docs/_workflow-skills.md) § Filing an issue): an open issue that
  would carry it gets a comment instead, it is the size of one PR, and it gets its Priority and
  Effort and goes on the board (§ For the workflow skills, Issue weighing). The agent decides and files; it does not ask the
  user to pick follow-ups.
- An issue is opened with its type in the same command, `gh issue create --type Bug --label publikace` (or
  `Feature`, `Task`), whichever skill or session files it. The types are defined in
  [docs/\_workflow-skills.md](../../docs/_workflow-skills.md). One opened without it gets it at once with
  `gh issue edit <n> --type …`.
- The design's words are Czech and its terms are fixed: _vydání_ (not _číslo_), _obrazové dílo_,
  _poskytovatel_, _souhlas_ — [docs/copy-context.md](docs/copy-context.md) lists them.

## Things that will bite you

**`packages/ui/ds/` is a copy of the design system, not its source.** `tokens.json`,
`components/bundle.css` and the fonts come byte for byte from the design system's artifact
([docs/design-project.md](docs/design-project.md)), and its `README.md` says from which version.
A change goes into the design system first and is copied there after, whole, for every Remix
app at once; the package's oxfmt leaves the folder alone so that a refresh stays a plain copy.
The copy is the reference: a component ported by the epic #1274 owns its block in a `css()` of
its own, so a refresh also ports each block its diff changed into the component that owns it, by
hand, in the same PR ([packages/ui/ds/README.md](../../packages/ui/ds/README.md) names them),
and runs `pnpm ui:tokens`, which writes `packages/ui/public/tokens.css` from `tokens.json` with
`light-dark()`. Only that and the fonts are served, through `packages/ui/public/styles.css`;
`components/bundle.css` is never linked.

**A generic component lives in `@vednemesicnik/ui`, not in `app/ui/`.** One that writes a design
system component's markup and imports nothing of Publikace's domain, routes, middleware or auth
goes into `packages/ui` ([packages/ui/AGENTS.md](../../packages/ui/AGENTS.md)), under its
`public/` whenever it imports nothing server-only, an island or not; the asset server serves only
that and `ds/` of the package. A change there is
checked by the package's gates and by Publikace's typecheck and suite alike.

**Server code another Remix app needs lives in `@vednemesicnik/server-kit`.** The asset server's
factory, the database's opening and migrating, the environment rule, the release gate,
`ReportError`, the mechanism of the Google sign-in (`sign-in/`: its variables, the cookies,
the session storage, the OAuth provider, the Google controller and the sign-out, `localPath`,
the membership client, the access list's address check and field errors), the signed envelope
and the Mailer client
(`mail/`: `createMailer`, its endpoint, the daily cap's variable, the e-mail's document with
the logo and `houseEnding`, every e-mail's ending), the account an app works as (`app-account/`: its
store, the encryption of its token, the trip to Google that connects it, its access token), the
background jobs' runner, records, states and words (`jobs/`) and the times a screen writes (`prague-time.ts`) are there
([packages/server-kit/AGENTS.md](../../packages/server-kit/AGENTS.md)); `app/assets.ts`,
`app/data/database.server.ts`, `app/data/session-storage.server.ts`, `app/auth/session.server.ts`,
`app/auth/environment.server.ts`, `app/data/drive-account.server.ts`,
`app/drive/access-token.server.ts` and `app/domain/access.ts` keep only Publikace's defaults and
policy and re-export the rest. A mechanism here that another Remix app comes to need moves into the package in the issue
that needs it, never copied; its policy stays here.

**`oxfmt` formats Markdown too.** The pre-commit hook only globs code, so an unformatted `.md`
commits fine and then fails `format:check` on push. Run `pnpm format` after writing docs.

**`.mcp.json` names one server over HTTP, and three names mean three things.** The repository
`../vdm-dev-exchange-mcp` holds the MCP server and is where it is started from; the server
registers as **`vdm-dev-exchange`**, which is the prefix on every one of its tools; and the room
it serves is `../dev-exchange-room`, a plain folder that is not a repository. `.mcp.json` holds
only `http://127.0.0.1:48000/mcp` and an `Authorization: Bearer ${VDM_EXCHANGE_CLAUDE_TOKEN}`,
so the token stays out of a tracked file. If the tools are missing, check that the server is up
on 48000 and that the key is in your `settings.local.json`.

**A participant reaches the room through `ask_*` and nothing else.** Whatever it must read goes
**into the thread**; `/ask-copy` puts the whole of `docs/copy-context.md` in the opening turn for
exactly this reason. The room being outside is a grant: never hand a participant a path in here.

**The watch is this side's, and so is the close.** `ask_wait` after every turn, held until the
thread closes. A turn that confirms and leaves nothing to ask back is answered by `ask_close` as
the very next call, with a resolution naming where the result is going.

**The background scripts are other repositories.** `SCRIPT__Publication__*` live next to this one
and deploy to Apps Script on their own. The app's API is their contract: a change to what an
endpoint takes or returns is a change in them too, so the API is versioned and a field is never
renamed in place. Each job claims its batch before it acts and confirms it with the batch's key,
so a run that dies between sending an e-mail and reporting it does not send it twice.

**The app's Registr rows are in its own list, _Vydání z aplikace_, never in _Vydání_.** Six
scripts pick their issues from _Vydání_ by _Aktivní_ and follow its _ID tabulky_ into the Evidence,
so an issue made in the app there would have `Approval_Send` send its clauses a second time. The
app's Registr is another spreadsheet than the scripts', and the app still renames, writes and
protects no list but its own, by name, and puts its protection back before every write;
`_meta.json` keeps `sheetId: null` so that the scripts' upload never writes into the app's
Evidence. The two Registrs merge, if they do, only at the cutover.

**One transaction at a time.** The app holds one SQLite connection, and a second `BEGIN` while
another transaction waits on an `await` fails, and a lone write in the meantime joins that
transaction and rolls back with it. Every transaction and write of the stores in `app/data/`,
and of the kit's session storage, goes through `oneAtATime(database, …)` from
`@vednemesicnik/server-kit/database.server.ts`. Nothing inside it waits on another call of it,
nor on Drive, the Mailer or anything but the database: a store method wraps its own statement or
transaction, and a helper it calls inside never wraps again.

**A store queries through `app/data/schema.generated.ts`**, never by hand from an untyped row:
data-table's `find`, `create`, `update` and `query(…)`, and a test sets its rows up with
`database.create(<table>, …)`. `sql` is for what the builder has no words for (`ORDER BY rowid`,
`EXISTS`, a left join), its rows read with `readTableRows()` or `readRow()` from the server kit's
`row-reader.server.ts`. The file is written by `pnpm db:types`, never edited.

**The typecheck reads neither SQL nor what a `create` leaves out.** After a change of the schema,
search `sql` for the column's name, and give a new required column to every `create` and `upsert`
of its table: they take a part of a row, so a missing one fails only when it runs. A row put into a
variable first is typed there (`let row: ArticlesRow`), or a column it no longer has passes too.

**A table keyed by something else than `id` is read by an object**: `find(printHandoffs,
{ issue_id })`, and the same for `update` and `delete`. A bare string is for the tables whose key
is `id`.

**A test's stored boolean is `true`, not `1`.** `assert` compares values of any type, so an
`assert.equal(batch.is_exact_consent, 1)` passes the typecheck and fails when it runs.

**A comparison in `where` is a call, not an object.** `where: { sent_at: { lt: … } }` passes the
typecheck and fails when it runs; `where: lt(publicMailLog.sent_at, …)` is the one that works.

**A left join's columns are typed as never `null`**, so one stays in SQL and `readRow()` reads it.

**`updateMany` and `deleteMany` refuse an empty `where`**, as `where: {}` is, and only when they run.
A condition that every row happens to meet is not refused.

**`update` throws when the row is gone; `updateMany` changes nothing.** What may meet a row a job or
another request has taken meanwhile uses `updateMany`.

**SQLite triggers mark the record, not the controllers.** `20261130120000_record_queue` marks an
issue's Evidence or the Registr in the same transaction as the change, on the columns the record
shows and no others. A column the record starts to show needs its trigger changed in a new
migration, or it reaches the sheet only with the daily rewrite. A write that keeps failing is a
`[drive] … was not written` line in the log each time, one Sentry event on its third failure in
a row, and nothing on a screen (`00d`). A change the record shows and the daily rewrite start a
new streak, so a record that stays broken reports about once a day.

**A trigger runs as the account that created it.** CI pushes code but never installs triggers.
Moving a script to `publikace.app@` means running its `setupTriggers()` as `publikace.app@` and
deleting the old trigger under `publikace@` the same day; two live copies send every e-mail twice.

**A shared link's pages and the API run without the session, the sign-in and CSRF.** `/l/{key}/…`
sets no cookie (`02a`) and a background job sends none to `/api/…`, so `skipWithoutSession()` in
`app/router.ts` takes those middlewares out for both, and the session-backed CSRF token with them.
What protects a link's form is the key in the address, the form's one-time key and the limit of
thirty articles an hour. The answer to the activity question has none of the last two: its token is
signed, and the round's state decides what it may still change. What protects the API is the job's
Google identity token and the job account it names. A page under `/l/` or `/api/` that needs a session is a sign that it belongs
behind `requireEditor()` or `requireProofreading()` instead.

**The app starts in `createPublikace(environment)`, and nothing under `app/` reads `process.env`.**
`app/publikace.server.ts` checks the configuration before it opens anything, so a misconfiguration
rejects with nothing left running, and it never listens, exits or handles a signal: a host that
serves other sites beside it does that, and `server.ts` is that host for this repository alone. A
variable is read in `app/auth/environment.server.ts` from the record the app was handed, so the host
can pass its own names; one that production requires is added to `checkConfiguration` too. Its
second argument is what else the host gives: `reportError`, the host's Sentry, which an error no
retry mends is handed to beside its log line (`@vednemesicnik/server-kit/report.ts`).

**`css()` loses to `vdm-sr-only` on the same element.** The mixes sit in the cascade layer `rmx`,
and the page's stylesheet (`packages/ui/public/styles.css`) keeps the utility unlayered, so on one
element the class wins whatever the order. Put the mix on a wrapper, or the value inline.

**A hydrated island's `<input value>` is controlled.** Typing into it is undone on the next
render. An island's inputs take `defaultValue`.

**A test imports `assert` from `@vednemesicnik/server-kit/assert.ts`.** The lint refuses
`remix/assert` in a `*.test.ts` or `*.test.tsx`, since its `deepEqual` takes any two `Temporal` values
of one type as equal. It does not see `node:assert`, which has the same trap, or a test's helper file,
and `expect(…).toEqual(…)` and an object given to `throws` or `rejects` stay blind to times everywhere.

**The API is public, so every call proves who made it.** A call from a script carries a Google
ID token, checked for its signature, its audience and the e-mail of `publikace.app@`; Portál's
question of what waits (`/api/v1/portal/waiting`), the web's of who is on the roster
(`/api/v1/web/roster`) and Žádosti's enrolments (`/api/v1/zadosti/enrolment/…`, which write to the
roster) carry an envelope signed with `SOURCE_SECRET_PORTAL`, `SOURCE_SECRET_WEB` and
`SOURCE_SECRET_ZADOSTI` instead. A call from the app to a script's `doPost` or to the Mailer is signed
with a secret that lives only in the Script Properties of a standalone project.

## Data rules

**This repository is public. No real data belongs in it** — not in fixtures, not in tests, not in
comments, not in the design. Authors, providers, e-mail addresses, Drive IDs, folder links and
shared-link keys must be fictional. Addresses are on two reserved `.test` domains, which nobody can
register and no mail can reach: `vednemesicnik.test` for the newsroom (editors-in-chief, groups, the
app's accounts in tests) and `external.test` for everybody outside it (authors, providers, a domain
that is refused). The app's own accounts are the one exception where a screen names them:
`publikace.app@vednemesicnik.cz` and `publikace@vednemesicnik.cz`.

**Never open `.env`.** It will hold live secrets (the Google OAuth client, the key the token of
`publikace.app@` is encrypted with, the secrets for the Mailer and the scripts); on Fly.io they are
`fly secrets`. The token itself is in the database, encrypted: an editor-in-chief connects the
account in Settings, so a revoked token is mended there and not by a deployment.
`.env.example` is the tracked template and documents every variable by name and purpose — read
that instead. Beware of `grep -r` from
the repository root, which reads `.env` before you can filter it out.
