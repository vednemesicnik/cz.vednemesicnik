# The modules of `@vednemesicnik/server-kit`

What the package already holds, by what an app needs. Read the section that fits before writing a
mechanism of your own; paths are relative to the package. The rules are in
[AGENTS.md](../AGENTS.md).

## Serving, requests and pages

- **`assets.server.ts`** — `createAppAssets({ environment, rootDir })`, an app's
  asset server: its `app/`, its `node_modules/`, and `packages/ui` mounted at `/assets/ui/…`
  with only `public/**`, `ds/fonts/**` and `ds/assets/**` allowed, compiled for the app's
  `.browserslistrc`; the script entry every page starts, `packages/ui`'s `public/entry.ts`, so an
  app writes none; and the stylesheet every page links, the package's `public/styles.css`; the
  `AppAssets` context key and `requestAssets()` for the page shell.
- **`middleware/`** — `serveAssets()` and `render()`, the two middlewares every app's router
  puts above its pages, `serveFavicons()`, which answers `/favicon.svg` and `/favicon.ico` from
  `packages/ui/favicon/` at the app's root, `serveManual(root)`, which answers `/manual` from the
  app's own `static/manual/` without a session and with `noindex`, with the stylesheet every manual shares under
  `/manual/ui/` (`packages/ui/manual/`), `readForm(limits)`, the form parser, which answers a form
  or a file over the app's limit 413 and reads a garbled body as an empty form, and `logRequests()`, Remix's logger with what the
  app's `redaction` says left out of the line (`withoutQueryOf()` a callback's query, `withoutQuery` any, `withPath()` a
  shared link's key), `referrerPolicy()`, which sends `Referrer-Policy: same-origin` with every
  answer that has no such header of its own, so a linked site never learns a page's address, and
  `provideRunningVersion()`, which leaves the app's `RunningVersion` in every request's context
  under `RunningVersionKey` for the panel's foot, and `path-scope.ts`: `outsideSegments()`, which
  keeps a middleware off the paths of a route group by their first segment, decoded as the router
  decodes it (the form parser off an API that reads its own body), with `firstSegments()` and
  `firstSegmentOf()`, and `segmentsOf()` and `withoutSegment()`, which find and leave out a link's key.
- **`browser-target.ts`** — the asset server's `target` from an app's `.browserslistrc`.
- **`error-pages.server.tsx`** — `answerWithErrorPages({ answer, appName, assets, reportError, wayOn })`,
  the `fetch` around an app's router: a person who opens a page or sends a form gets
  `@vednemesicnik/ui`'s `ErrorPage` in place of a bare 403, 404 or 405 and of an error the router
  let through, which it logs and reports; a script, another app and an asset keep the bare answer.
  A bare 422 to a sent form becomes the page too, with the answer's text as the sentence of the rule
  that refused it, so the text is one a person can read. That page sends the person a step back to
  what they filled in, so a form with a field to fill whose rule may end so is sent as a whole page
  (`data-rmx-document`), as log 0177 says of a form with a written text.
  Every such page sends `Referrer-Policy: same-origin`, in an app without `referrerPolicy()` too,
  unless the bare answer had a policy of its own.
  A route therefore answers a bare `text/plain` refusal and draws a page only where it has more to
  say. Each app's `wayOn` (`app/error-way.ts`) decides where the page leads from the address, the
  status and whether a form was sent, and nothing else, since after a 500 there is no session to
  ask (log 0177).
- **`answered-text.ts`** — `answeredText(answer)`: what a text answer says, read around an app's router,
  whose `compression()` may already have encoded it.
- **`page-toast.server.ts`** — `flashToast(context, toast)` and `takeToast(context)`, the
  one-line report (`PageToast`: message, tone, optional detail) a request leaves in the session
  for the page its redirect leads to, read once, with an `id` new for every page, so a toast that
  follows another on the same page is drawn anew. Its words and where it is drawn stay in each app.
- **`running-version.ts`** — `runningVersion(environment, app)`: the release from `VERSION`
  (`publikace-v1.1.1` → `1.1.1`), else the short `COMMIT`, else a development build outside
  production, else nothing; the deploy bakes both into the image as `<APP>_VERSION` and
  `<APP>_COMMIT`.
- **`closing.server.ts`** — `settleBeforeClosing(work)`, how an app's `close()` waits for questions
  whose answers still write into the database: three seconds at most, inside the host's limit.

## Environment, logs and reports

- **`environment.ts`** — the `Environment` record, `isProduction()`, the release gate
  `isUnreleased()`, and `requiredVariable()`/`optionalVariable()`.
- **`release-gate.server.ts`** — `releaseGate(environment, answer)`, the gate of a whole app before
  its first version: around the app's finished `fetch`, a bare 404 on every path in production. The
  app asks `isUnreleased()` before it starts its background work too.
- **`report.ts`** — `ReportError`, the shape of the host's error tracking, and `ignoreErrors`.
- **`log-line.ts`** — `logLine(text)`, a text from outside as one bounded line for the log.

## The database

- **`database.server.ts`** — `openDatabase()` (WAL, foreign keys, busy timeout, and with
  `isErasingDeleted` a deleted row overwritten, of which `eraseDeletedRows(database)` then
  leaves nothing in the files), `observeWrites()`, which tells how long each write waited for its turn,
  `migrateDatabase(database, directory)`, `databasePath(environment, fallback)` and
  `oneAtATime(database, run)`, the queue every transaction and write of an app takes its turn in,
  one per database, so the apps the host runs side by side never wait on each other.
- **`row-reader.server.ts`** — the rows of a query written in SQL, typed: `readTableRows(table,
  result)`, a `SELECT *` as the rows of a table from the app's `schema.generated.ts`, and
  `readRow(source, row)`, any other row read by the kind each column has to be (`text()`,
  `integer()`, `real()`, `bool()`, `bytes()`, `stamp()`, `oneOf()` and the optional forms of some). A column that is missing or
  holds something else throws a `RowShapeError` with its name and never its value.
- **`key.server.ts`** and **`row-id.server.ts`** — `newKey()`, the CUID every key an app makes
  is (a form key, a run key, a Drive tag), `isKey()` and `isFormKey()`; `newRowId()`, a new row's
  ID, and `isRowId()`, whether a value from an address, a form or a payload can be one.
- **`person-names.server.ts`** — `readPersonNames(database)`, everybody in an app's `people` as a
  history calls them, `PersonName` of `packages/ui`: the name Google gave last, the address beside it
  where two people share the name, or the address alone. Read the rows that name people first and the
  names after them. `readPersonNamesByEmail(database)` gives the same for an address, itself where nobody
  has it.
- **`migrations/`** — what a migration repeats, generated, and what its tests need; how each is
  used is in [docs/migrations.md](migrations.md) § A new migration, step by step. Only an
  app's `scripts/schema.ts` and its suite import it, never its router:
  - `command.server.ts` — `runSchemaCommand()`, an app's `pnpm db:types`, `db:down` and
    `db:rebuild`;
  - `schema-module.server.ts` — `schemaModule(directory)`, the text of an app's
    `app/data/schema.generated.ts`: a `table()` and a row type for each table of the migrated
    schema;
  - `down-sql.server.ts` — `downSql(directory, name)`, the `down.sql` of a migration;
  - `rebuild-sql.server.ts` — `rebuildSql(directory, name)`, a whole rebuild from a draft of the
    new tables;
  - `round-trip.server.ts` — `roundTripDepartures(directory)`, every migration whose `down.sql` is
    missing, fails or does not bring the schema back; an app's suite expects none;
  - `migration-trial.server.ts` — `tryMigration(directory, migration, seed, run)`, a seeded
    database one migration away from having it, for that migration's own test;
  - `schema-snapshot.server.ts`, `schema-change.ts`, `table-copy.ts`, `sql-text.ts`,
    `scratch-database.server.ts` — the parts these are made of.
- **`schema-conventions.server.ts`** — `schemaDepartures(database)`, every departure of a
  migrated schema from [docs/migrations.md](migrations.md) § Writing the SQL: a table not
  `STRICT`, a key or a reference not `TEXT`, a boolean not `INTEGER NOT NULL` with its `CHECK`. Every Remix
  app's suite expects none.

## Dates and times

- **`stamp.ts`** — `stamp()`, `parseStamp()` and `optionalInstant()`, an instant as the apps'
  databases, sessions and cookies keep it. `parseStamp()` answers `null` to what it cannot read,
  `optionalInstant()` only to `null`. In a row of an app's generated tables, a time that may be
  missing goes through the second and a required one through `Temporal.Instant.from()`; in a row read
  by `readRow()`, through its `stamp()` or `optionalStamp()`. The one exception is
  `job_runs.finished_at`, whose reason is in `jobs/job-runs.server.ts`.
- **`prague-time.ts`** — the dates and times the apps write, on the Prague clock.

## Lists and Settings

- **`order.server.ts`** — a list whose order somebody decides (Portál's links and sections,
  Publikace's roles, a column of Úkoly's board): `moveOf(context)`, the move a form of `@vednemesicnik/ui/order-form` sent, one
  place on, to the start or to the place a drag ended at, and `moveTo()`, the order after it, or `null` when the order
  is no longer the one the person saw. `backToOrder()` answers a move with the order mode again and
  `takeMove()` hands that page the move for `@vednemesicnik/ui/ordering-items`. Who may move what and where the order is stored stay in each app.
- **`page-number.ts`** — `pageNumberOf(value)`, the page of a list `?page=` names, `null` for what is no
  page (Schůzky's archive, Publikace's roster, Žádosti's queues). What a page that is none or past the last gets stays in
  each app.
- **`list-pages.ts`** — `listPage(listed, asked, size)`, one page of a list read whole, the last one for
  a page past it; `placeOf(…)` and `placeOfSuccessor(…)`, the page and the row an item stands on, or the one
  that took its place (Publikace's roster, Žádosti's queues). The order, the filters and the addresses
  stay in each app.
- **`folded.ts`** — `folded(text)`, a text without its diacritics, case and invisible characters, for
  a search among people (Schůzky's invitees, Publikace's roster). What is searched and in which order
  the matches stand stay in each app.
- **`settings-change.server.ts`** — what every change in an app's Settings reads of its request
  (`formText()`, `rowIdParam()`) and `roleLost(context, home)`, the answer to a sender who no longer
  administers, with `ROLE_LOST_MESSAGE`. The pages and what is changed stay in each app.
- **`settings-changes/settings-changes.server.ts`** — who changed what in an app's Settings, one row
  of `settings_changes` for each field: `recordSettingsChanges(transaction, …)`, called inside the
  transaction of the change itself, `recordSettingsChangesOf()`, the same for whoever is known by their
  address, and `createSettingsChangeStore(database)` with `all()` and
  `latest()` for `SettingsChanges` and `SettingsChangesSummary` of `packages/ui`. The app's migration
  creates the table, whose shape is in the module, and the app's sweep of `people` keeps everybody it
  names. The fields, what they are called and their sections stay in each app.
  **`item-name-after.ts`** — `itemNameAfter()`, what an item of a list was called after a given save, for
  the rows that name it beside another of its values (Portál's sections, Úkoly's boards).

## Public forms, limits and uploads

- **`form-stamp.server.ts`** — the honeypot of a public form, which `FormStampFields`
  (`@vednemesicnik/ui/public/form-stamp-fields/`) draws: `signFormStamp()` signs the instant the
  form was drawn and `isPersonsSend()` checks it and the hidden field, each for a purpose the app
  names, so one form's stamp never passes another's (Žádosti's request, Schůzky's open link).
- **`client-address.ts`** — `clientAddress(request, environment)`, whom a limit per IP address
  counts: `Fly-Client-IP`, which holds the visitor only while the app's DNS record is not
  proxied by Cloudflare.
- **`limits.server.ts`** — `createLimitStore<Kind>(database, { newId })`, the counters of an
  app's limits in its `limit_events` table (its shape is in the module), each row keyed by the
  app's `newRowId()`: `reserve()`, `nextFreeAt()` and `sweep()`. The kinds, the keys and how long a row is kept stay in each app.
- **`capped-body.server.ts`** — `readCappedText(message, limit)`, a request another app sent or
  the answer of one an app asked, as text, or `null` past the limit, read no further than it;
  `readCappedBytes` gives the bytes, and `readUploadedBytes(request, { deadlineMs, limit })` a file a
  person sends, `too-large` or `cut` when it stalls past its deadline (Publikace's artworks,
  Žádosti's signed declarations).
- **`body-slots.server.ts`** — `createBodySlots(count)`, how many uploads an app reads and stores at
  once, the rest waiting their turn, since the apps share one process's memory (the same two). How
  many stays in each app.

## Calls between the apps and the scripts

- **`signed-envelope.server.ts`** — `signEnvelope()`, how an app signs a call to an Apps Script
  web app or another app's server: HMAC-SHA256 over `${timestamp}.${payload}`, which
  `Toolkit.readSignedRequest` checks in a script and `verifyEnvelope(body, callers, at)` on an
  app's server (Žádosti's status API, a source Portál asks), five minutes either way
  (`ENVELOPE_WINDOW`).
- **`signed-call.server.ts`** — `callSigned()`, one app's server calling another's in that envelope:
  one attempt in a time limit, no redirect followed, the answer capped. It tells an answer, a
  refusal by its status, too long an answer and no answer apart; pausing, reporting and reading the
  answer stay in the app (Portál's sources, Schůzky's question about a request, Žádosti's roster).
- **`signed-address.server.ts`** — `readSignedAddress(request, callers, at, limit)`, another
  app's server asking about one address: the body capped, the envelope verified, the signed
  `{ "email" }` normalized, or a refusal (`too_large`, `invalid_signature`, `invalid_payload`) with
  its status in `SIGNED_ADDRESS_STATUS`. What the app answers stays its own (Žádosti's status API,
  Publikace's answer to Portál).
- **`portal-waiting.server.ts`** — `answerPortalWaiting(request, { answer, callers, now })`,
  Portál's question of what waits for an address as every source app answers it: 404 without a
  caller, the refusals of `readSignedAddress` under `WAITING_BODY_LIMIT`, then `{ "cards" }` as
  the app's `answer` decides, `no-store`, and a log line with the caller and the outcome, never the
  address; `portalCallers(environment)`, Portál by `SOURCE_SECRET_PORTAL`; and `PortalCard`, the
  contract's card. Whom a card is shown and what it counts stay in each app (Publikace, Žádosti,
  Schůzky, Úkoly).
- **`envelope-secret.ts`** — `envelopeSecret(environment, name)`, the secret of such a call read
  from the variable the app names: `null` when unset, a deployment refused under
  `ENVELOPE_SECRET_MIN_LENGTH` (32) characters. Which variables there are stays in each app.
- **`app-address.ts`** — `appAddress(environment, name)`, where such a call goes, read the same way:
  `null` when unset, a deployment refused for what is not an address, or not `https:` in production.

## E-mail

- **`mail/`** — a mailbox's Mailer (`SCRIPT__Mail__Send`), without the e-mails themselves:
  - `mailer.server.ts` — `createMailer(endpoint)`, which sends one message in a signed envelope,
    with a copy (`cc`) and attachments when it has any, and never throws, `isPermanentRefusal()` and `mailerUnavailable`;
  - `environment.ts` — `mailSendEndpoint()` (`GAS_MAIL_SEND_URL`, `GAS_MAIL_SEND_SECRET`) and
    `publicMailPerDay(environment, fallback)`;
  - `document.server.ts` — `htmlDocument(subject, body)`, the document around every e-mail's
    body with the magazine's logo above it (`EMAIL_LOGO_URL`) and the font stack, which a table's
    cell repeats (`EMAIL_FONT_FAMILY`), and `escapeHtml()`;
  - `body.server.ts` — the parts of a body, as the design system's `EmailMessage` draws them:
    `emailParagraph(html, kind)` and `emailText(text, kind)`, which ties and escapes the app's own
    words, in the kinds `text`, `small` and `label`; `emailCard(paragraphs, { heading, isLast })`
    for a contract or a reason a person wrote; `typedParagraphs(text)`, what a person typed as
    HTML with its breaks; `emailButton(href, label, { ariaLabel, isLast, variant })`, `primary` for
    the e-mail's one step and `outline` for another answer; `emailButtonPair(primary, outline)` for
    two ways open at once. `isLast` takes the space from under a card or a button that stands right
    before the ending;
  - `email-colors.ts` — `EMAIL_COLORS`, every colour an e-mail sets, by its role; a test holds them
    to `packages/ui/ds/tokens.json`;
  - `house-ending.server.ts` — `houseEnding(lines)`, the ending of every e-mail of the apps in
    one shape: the sign-off where there is one, the magazine, the line about answering and when the reader's data is
    deleted, where there are any, the association with its IČO (`ASSOCIATION_NAME`,
    `ASSOCIATION_ID`) and why the e-mail came; `areTied` leaves the lines as the app tied them, for
    one that quotes a title somebody typed;
  - `fake-mailer.server.ts` — `createFakeMailer()`, the mail service of an app's suite and fake: what
    it took, a repeated key dropped as the real one does, and switches that make it fail or slow.

  Which mailbox, the sender's name, what an e-mail says (the ending's lines included), the
  parts no other app has and the cap's default stay in each app.

- **`mailboxes.ts`** — `newsroomMailbox(domain)`, `personalDataMailbox(domain)` and `membershipMailbox(domain)`, the
  association's addresses more than one app sends people to; one an app has alone stays there.

## Background jobs

- **`jobs/`** — an app's background jobs: their record, their words and what the screens of
  `packages/ui` (`jobs-table/`, `job-detail/`, `public/jobs-banner/`, `public/jobs-summary/`) draw:
  - `job-runs.server.ts` — `createJobRunStore(database, { newId })`, the runs and the starts by
    hand in the app's `job_runs` and `job_starts` tables; `prune()` forgets the old ones;
  - `job-run.ts` — a job's state and whether it failed twice in a row or stopped;
  - `job-schedule.ts` — `ExactTimes`, the Prague times of a job an app runs itself: once a day, every
    hour, or every few hours or minutes from midnight, with how late a missed one is made up for;
  - `scheduled-job.ts` — `ScheduledJob`, a job an app runs itself: when, and after how long a run cut
    off is taken up again;
  - `job-runner.server.ts` — `createJobRunner()` starts the jobs whose time came, makes up for a missed
    one once, starts one by hand and records every run;
  - `run-meter.server.ts` — `createRunMeter()`, which the runner takes when an app wants to know what a
    run costs the process: the event loop's delay and the wait of others' writes, against a quiet window;
  - `job.ts`, `job-tag.ts`, `job-callout.ts`, `job-history.ts`, `jobs-summary.ts`,
    `schedule-text.ts` — the type `Job`, which an app's list of jobs fills, and the sentences said
    of one;
  - `job-screens.server.ts` — reads the store into what the pages, the Settings' sentence and the
    banner take;
  - `failing-jobs.server.ts` — `loadFailingJobs(runs, { now, watchedBy })`, the jobs that keep failing
    in the request for the banner, of those the app tells the person who asks about;
  - `periodic.server.ts` — `startPeriodicJob()`, a function run in the process every so often;
  - `failing-work.ts` — `failingWork()`, the jobs' work with some jobs throwing on purpose, for the
    fakes and the suites;
  - `fake-job-controls.server.ts` — `createFakeJobControls()`, the panel of an app's fake that runs a
    job at once, on a later day too, and makes it fail.

  Which jobs there are, when they run, what they do and who may see them stay in each app.

## Sign-in

- **`sign-in/`** — the mechanism of a Google sign-in, without its policy:
  - `environment.ts` — `sessionSecrets()`, `appOrigin(environment, developmentOrigin)`,
    `googleCredentials()`, `authorizedDomain()`, `initialAdminEmail()`, `initialDomainAdminEmail()`,
    `groupMembershipEndpoint()` (`GAS_GROUP_MEMBERSHIP_URL`/`_SECRET`, required in production);
  - `cookies.ts` — the session cookie, the signed-in-until marker and the choose-account marker,
    named by the app's prefix, as long as its lifetime and sent under its `path` (`/` unless the
    app narrows it); `readSignInEnd()`/`forgetSignInEnd()`, which tell an expiry from a session
    that ended early and forget the marker once it has been told; and `choosesAccount()`,
    `chooseAccountFor()` and `forgetChooseAccount()`, the marker that makes the next sign-in a
    chosen one, set by a sign-out for the lifetime and by a silent attempt for 10 minutes;
  - `silent-sign-in.ts` — the silent sign-in's words: `SILENT_ATTEMPT_PAUSE`, Google's answers
    to `prompt=none` that only say the person has to choose (`QUIET_GOOGLE_ERRORS`), the way to
    Google without a click (`silentStartPath()`) and the sign-in page an attempt that let nobody
    in ends on (`quietSignInPath()`);
  - `form-page.ts` — `formPagePath()`, the page a form refused for lack of a sign-in comes back
    to, only when `Referer` says it is the app's own: that page, or the nearest page above an
    address that answers no `GET`, among the app's pages that `appPages(routes)` reads off its
    route map;
  - `session-storage.server.ts` — sessions as rows of the app's `sessions` table (its shape is in
    the module), the lifetime fixed at the insert, a save that cannot bring back an ended row;
    the app hands in the lifetime and the reader of the `email` column;
  - `session-sweep.server.ts` — `sweepExpiredSessions()`, which an app's job calls;
  - `google.server.ts` — the OAuth provider for a Workspace domain, with Google's account chooser
    or silent (`prompt=none`), the profile read off the verified token, and the one-line log of a
    return that did not finish;
  - `local-path.ts` — `localPath()`, the only `redirectTo` a sign-in follows;
  - `group-membership.server.ts` — the client of `SCRIPT__Auth__Group_Membership`: whether an
    address is in a Google group, asked with the shared secret in the body over HTTPS, an
    unreachable service an answer of its own (`unavailable`), never a yes;
  - `group-answers.server.ts` — that service's answers kept in the process by address and group
    (`createGroupAnswers()`): a yes or a no 10 minutes, asked again in the background from 5 on, so
    only a request after a longer pause waits; a "don't know" 1 minute, never in place of a yes or a
    no that still holds; one question in flight per key, at most 2,000 kept. `renew` asks at once,
    for a sign-in that promises a check, and `idle()` waits for the questions under way, for an app
    whose check writes into its database. For an app that asks about a group beyond a sign-in
    (Portál's sections, Žádosti's queues, Schůzky's organisers, Publikace's answer to Portál). An
    app keeps no second copy of an answer, whose time would add up with this one's; Publikace, whose
    session keeps a whole decision, takes the constants alone and asks the service itself (log 0179);
  - `access-address.ts` — the address typed into a Settings' access list: `checkAddress()`,
    `normalizeEmail()`, `isOnDomain()` and the field errors and toasts every app's list words
    the same way (`OFF_DOMAIN_MESSAGE`, `duplicateMessage()`, `unknownGroupMessage()`, the one wording of what to do about such a group, at the field and under a
    row, `GROUP_CHANGE_SHOWS`,
    `MEMBERSHIP_UNAVAILABLE_MESSAGE`, `groupRefusal()`, `addedGroupMessage()`, `administratorHint()`, `administratorAddedMessage()`);
  - `unknown-groups.server.ts` — `answerUnknownGroups()`, which answers a Settings page that asks,
    once it stands, which of its groups the membership service does not know (Publikace, Schůzky, Fakturace;
    log 0227);
  - `administrators.server.ts` — `createAdministratorStore()`, the named accounts that administer an
    app, in its `administrators` table (its shape is in the module): who may add and remove whom,
    the first from `INITIAL_ADMIN_EMAIL` (`seedInitialAdministrator()`), and `administers()` for a store's own transaction
    (Portál, Úkoly, Fakturace, Schůzky). With a `changeField` it records who was added and removed among the
    changes of Settings (Portál, Úkoly, Fakturace, Schůzky);
  - `people.server.ts` — `createPeopleStore()`, everybody who signed in, one row of the app's `people`
    for each address (its shape is in the module), and `sweepPeople()`, the nightly deletion of whoever
    no row, session or administrator names, which reads from the schema what refers to a person
    (Portál, Úkoly, Schůzky; Publikace takes the store and sweeps by a query of its own, since its
    administrators are marked accounts);
  - `listed-groups.server.ts` — `createListedGroupStore()`, a list of Google groups an app's
    administrators keep, in a table of the app's own (its shape is in the module): add, remove,
    the name last given, all checked against the app's own administrators, and recorded among the changes of Settings with a
    `changeField`. What a listed group may
    do is the app's (Publikace's access, Schůzky's organisers and the groups a meeting may invite,
    Fakturace's access);
  - `administrator-rows.ts` — `administratorRows()`, an app's list of administrators as the rows
    `AdministratorRow` of `packages/ui` draws, and `isRemovable()`, whether one of them may be
    removed: not oneself and not the last. A list that does not say who added them leaves it out (Portál, Úkoly, Schůzky, Fakturace);
  - `administrator-steps.server.ts` — `addAdministrator()`, `askedAdministrator()` and
    `removeAdministrator()`, what the three actions of Settings do between the app's own access check
    and its page. The first gives back a refused form for the app to draw again (Portál, Úkoly;
    where the form adds a group too, Fakturace and Schůzky take the last two);
  - `fake-google.server.ts` — the fake Google an app's fake and suite sign in through
    (`createFakeGoogle()`), its accounts and what a silent attempt meets (`FAKE_GOOGLE_SESSIONS`)
    switched on `/_fake`;
  - `domain-decision.ts` — `decideDomainSignIn()`, whether Google vouched for an account of the
    domain (a verified address, `hd` and the address both on it), and `DOMAIN_SIGN_IN_ERRORS`,
    the `?error=` codes of a sign-in the domain alone decides, and their sentences
    (`domainSignInMessage()`, `domainRefusalMessage()`); an app with a list of its own layers it
    over this one;
  - `sessions.server.ts` — `signInSessions({ identityKey, lifetime, path, prefix })`, an app's
    session cookie, signed-in-until marker, session storage and the reader of the row's `email`,
    named by its prefix and its identity key;
  - `google-controller.server.ts` — `createGoogleSignInController(routes, options)`, Google's
    code flow on the app's `start` and `callback` routes, the fake Google's way included, and
    after it the order every app keeps: the app's `decide`, its `refuse` for a refusal or a
    failed return, its `record` before `completeAuth()` rotates the id, its `open` that fills the
    new session, then `redirectTo` or `home` with the marker. `start` with `?silent=1` asks Google
    with `prompt=none` once a visit, never while the choose-account marker lasts; an attempt that
    lets nobody in, whatever Google or the app's policy answered, ends on the app's `signInPath`
    without a message and without `refuse`. Its hooks see the app's own request context, as
    `RouterTypes` declares it;
  - `sign-out.server.ts` — `signOut(context, options)`: the app's identity keys unset, the id
    rotated, the moment flashed under the app's key, the signed-in-until marker forgotten, the
    choose-account marker set, and `<signInPath>?signed-out=1`;
  - `sign-in-redirect.server.ts` — `createSignInRedirect({ fallbackPath, googleStartPath, pages,
    signInPath })`, the answer to a request that needs a sign-in and has none
    (`signInRedirect()`, also for `csrf()`): a silent sign-in through Google, or the sign-in page
    with `expired`, since an expiry is said rather than renewed; `refusedRedirect()`, the sign-in
    page with the app's own reason for somebody signed in whom it does not let on;
    `hasSignInExpired()`, and
    `withSignInSetup()`, which wraps the app's identity middleware so that both read its origin
    and marker;
  - `fake-group-membership.server.ts` — `createFakeMembership(groups)`, the membership script of
    an app's suite and fake, its mode switched on `/_fake`.

  Who may sign in, how long a session lasts, the session's keys, which groups are asked, the
  routes, the pages and what happens once Google has vouched for somebody stay in each app.

## The Google account an app works as

- **`app-account/`** — the one Google account an app works as (Publikace's `publikace.app@`), with
  no API of its own:
  - `environment.ts` — `accountTokenKey(environment, name)`, the key of its token, and
    `accountEmail(environment, name, mailbox)`, the only address accepted, each from the variable
    the app names;
  - `token-cipher.server.ts` — AES-256-GCM for the refresh token in the database;
  - `account-store.server.ts` — `createAccountStore(database, { area, key, reportError, table })`,
    the account and its encrypted refresh token as the one row of the app's table (its shape is in
    the module): never connected, connected or disconnected. `area` is the prefix of its log lines
    and the area of its reports. With a `changeField` a connection is a row of `settings_changes` under
    that field, in the same transaction (Publikace, Žádosti, Fakturace, Schůzky); a disconnection is never
    one, since nobody did it;
  - `connection.ts` — `decideConnection()`, whether a return from Google may become the account:
    the expected address, every scope the app needs, a refresh token;
  - `account-address.ts` — `shortAccount()` and `accountDomain()`, the two parts of its address;
  - `connect.server.ts` — `createAccountProvider()`, the OAuth client that asks for the account
    offline with the app's scopes, and `connectAccount()`, which decides and stores;
  - `connection-refusal.server.ts` — why the last return was refused, left in the session for the
    next page to take once;
  - `access-token.server.ts` — `createAccountToken()`, the access token the app's calls carry:
    kept until five minutes before its expiry, one refresh for concurrent callers, dropped on a
    `401`, and `invalid_grant` marks the account disconnected;
  - `consent.server.ts` — `createGoogleConsent()`, the way to Google's consent and back for the
    app's own callback and scopes, and the `AccountConsent` it shares with the fake;
  - `connect-steps.server.ts` — `startConnection()` and `finishConnection()`, what the two actions
    of Settings do between the app's own access check and its redirect;
  - `connected-account.server.ts` — `createConnectedAccount()`, the store, the consent and the token of
    an app with its account in the table `app_account`, from the app's variables, scopes and callback;
  - `connection-words.ts` — what is said around connecting the account: `connectHint()`,
    `connectedToast()` and `refusalMessage()`, with the permission the app asks for, and
    `accountBannerText()`, the banner's sentence with what does not work without it;
  - `account-card.ts` — `accountCard()`, the account as `AppAccountCard` of `packages/ui` draws it,
    from its state (`AccountView`) and what the app says of it (`AccountWords`);
  - `account-status.server.ts` — `loadAccountStatus(account, isShown)`, the account's state in the
    request for the banner, for whom the app says;
  - `fake-consent.server.ts` and `fake-consent-controls.server.ts` — `createFakeConsent()`, the
    consent and the token endpoint of a suite and a fake app, and its section on `/_fake`;
    `withFakeApis()` adds the fakes of Google's APIs.

  Publikace connects over its own Drive context and uses neither the consent nor the steps; its words
  and its card are the shared ones.

  The scopes, the variables' names, the table and its migration, who may connect the account, the
  routes, the permission's name and what the app does as the account, or cannot do without it, stay
  in each app.

- **`google/`** — `google-call.server.ts`: `createGoogleCall()`, one call to a Google API as the
  app's account, JSON or a file's raw bytes, which tells _not sent_ from _no answer_, gives the `Location` an
  upload goes to, and an app's own fault from a busy Google,
  and `createLogFailure()`, which logs a failure without the address; `google-ask.server.ts`: `createGoogleAsk()`, the same
  call with an answer sorted for its caller: done, not connected, refused or unanswered; `sheet-cells.ts` writes a spreadsheet's cells: a text that is never a formula, a day and an
  amount; `column-letters.ts` names a spreadsheet's column; `spreadsheet-url.ts` is where one opens for a person; `google-json.ts` reads an
  answer nobody typed. Which API and what its answers mean stay in each app.

## Tests, fakes and an app served alone

- **`assert.ts`** — `remix/assert` for the tests: its `deepEqual`, `partialDeepEqual` and
  `notDeepEqual` compare `Temporal` values, which the originals take as equal. Only tests import
  it, the package's own by its relative path, and the lint of the package and of each app refuses
  `remix/assert` in them. What stays blind to times is in Publikace's
  [AGENTS.md](../../../apps/publikace/AGENTS.md) § Things that will bite you.
- **`fixtures/migrations-folder.ts`** — `withMigrations(migrations, run)`, a folder of migrations
  written from their SQL and deleted afterwards, for this package's own suite.
- **`fixtures/page-change.ts`** — `readPageChange(html)`, what a page draws for a page change that
  waits or fails: the line, the toast with the page it names, the dialog's own place and where its
  forms lead.
- **`fixtures/dialog-return.ts`** — `readDialogReturn(html, address)`, what a page under a dialog
  offers the focus once the dialog is closed: what leads to its address, the heading and the
  island.
- **`fixtures/section-headings.ts`** — `readSectionHeadings(html)`, the headings that name a page's
  sections in its order; it throws on a section no heading names.
- **`fixtures/manual.ts`** — `describeManual({ start, staticDirectory, title })`, the suite of an
  app's manual: `/manual` answers anybody with no cookie and `noindex`, every screenshot it names
  is served, every place its links lead to is on the page, and nothing beside it is served.
- **`fixtures/garbled-form.ts`** — `garbledForm(url)`, a form posted as a scanner posts it, one
  field whose bytes are not UTF-8, for each app's suite to hold that its router refuses it
  without a 500 or a report.
- **`fixtures/test-browser.ts`** — `createTestBrowser({ fetch, origin, headers, signIn })`, the
  browser an app's suite drives its router with: a cookie jar, no redirect followed but by
  `follow` (a silent sign-in's way to the fake Google and back), `get`,
  `post` of a form with `Origin`, `request` for any other, `csrfToken(from)`, `snapshot()` and
  `restore()` of the jar, and `signIn(account, redirectTo)` through the app's sign-in page, its
  Google start and the fake Google; and `textOf(response)`, a page with `tied`'s non-breaking
  spaces plain and every `EmailAddress` whole. Each app passes its router, its origin and its
  routes. Only an app's suite and its harness import it, never its router.
- **`standalone/`** — an app served alone on a developer's machine, never by the host:
  - `serve-alone.server.ts` — `serveAlone(app, options)`, which serves it until SIGINT or SIGTERM
    and then closes every connection at once, the app and the process, and `listenPort()`;
  - `development-server.server.ts` — `serveForDevelopment(app, environment, defaultPort)`, what
    an app's own `server.ts` runs (`app:dev`, `app:start`), behind `remix/node-hmr`'s proxy when
    there is one;
  - `fake-server.server.ts` — `refuseProduction()`, `fakeAddress()` and `serveFake()`, what an
    app's `scripts/fake-app.ts` runs (`app:fake`): on 127.0.0.1 alone, an error a 500.

  Each app keeps its port, its entry and the lines it prints.

- **`never-answer.ts`** — `neverAnswer(signal)`, another app that stays silent until its caller gives
  up, for the fakes and the suites (Schůzky's question about a request, Žádosti's roster).
- **`fake-envelope-secret.ts`** — `FAKE_ENVELOPE_SECRET`, the secret Portál's fake shares with
  Publikace's, Žádosti's, Schůzky's and Úkoly's, so a running Portál fake can ask a running source
  app's fake.
- **`fake-controls.server.ts`** — `fakeControlsPage(app, body)`, the page of controls an app's
  fake (`pnpm app:fake`) serves under `/_fake`, drawn as a blueprint with inline CSS only. The
  markup decides the look: an `<h1>` over the sheet, each group a `<section>` whose first child
  is its `<h2>`, an `<h3>` inside a panel, `<button>`s in their own `<form>`, a disabled button
  for the choice already made, `<ul>`, `<table>`, `<code>` and `<strong>` for a state. Only an
  app's `fake-app.server.ts` imports it, never its router. `choiceList()` is its list of buttons
  with the one that holds locked and marked, and `sentChoice()` reads what one of them sent.
