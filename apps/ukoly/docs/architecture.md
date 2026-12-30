# Architecture

How Úkoly is built and how it talks to Google and the other apps. What it does:
[product.md](product.md); what it protects: [security.md](security.md).

**Status: describes `ukoly-v1.0.0`** (#1842), designed on 1 and 26 Dec 2026. It follows
Portál ([../../portal/docs/architecture.md](../../portal/docs/architecture.md)) wherever Úkoly needs
the same thing, and Žádosti where it says so, so what is said there about the host holds here unless
this document says otherwise. The shared code it names is described in
[the server kit's modules](../../../packages/server-kit/docs/modules.md) and
[the UI package's components](../../../packages/ui/docs/components.md).

## Context

```mermaid
flowchart LR
  M["Member on the domain"] -- "session cookie" --> HOST
  subgraph Fly["Fly.io · cz-vednemesicnik, one process"]
    HOST["Front server<br/>routes by Host"]
    APP["Úkoly<br/>Remix 3, Node 26, SQLite"]
    PORTAL["Portál"]
  end
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in<br/>Úkoly's own Internal client"]
    GM["SCRIPT__Auth__Group_Membership"]
  end
  HOST -- "ukoly.vednemesicnik.cz" --> APP
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
  PORTAL -- "HMAC envelope,<br/>/api/v1/portal/waiting" --> HOST
```

Úkoly calls nothing else: no mail service, no Drive, no calendar.

## The stack and where it runs

As Portál:

- **Remix 3**, server rendering, **Node 26** (`Temporal`, `node:sqlite`, type stripping), the
  tools of the other Remix apps (oxlint, oxfmt, `remix test`, `remix doctor`).
- **`createUkoly(environment, { reportError })`** in `app/ukoly.server.ts`, the whole app as
  `{ fetch, close }`; it owns no process and refuses a misconfiguration before anything is opened,
  so a refused start leaves no database behind. Only a missing first administrator is found later,
  in the database.
- **Production**: `ukoly.vednemesicnik.cz`, one more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the web and the other apps
  (`docs/_deploy-to-fly.md` § Úkoly):
  - its variables are `UKOLY_<name>`, handed over without the prefix by the host
    (`server/app-environment.ts`), with the host's own `NODE_ENV`;
  - only its start fails alone: a refused configuration leaves its host answering 503, and the
    other apps keep serving;
  - its errors reach Sentry tagged `app: ukoly`, with the version and the commit the deploy bakes
    into the image as `UKOLY_VERSION` and `UKOLY_COMMIT`; `app/host-contract.test.ts` holds
    `createUkoly` to the shape the host loads;
  - its database is `/data/ukoly.sqlite`, beside the others and in the host's backup;
  - its DNS record is not proxied by Cloudflare, as every app's is, so that Fly holds its
    certificate and Portál can ask it.
- **The design system and the page shell from `packages/ui`**, the server code from
  `packages/server-kit`: the asset server and the middlewares, the database's opening and migrating,
  the environment rule, the release gate, the Google sign-in and the session, the groups' answers,
  Portál's question in the signed envelope, the periodic jobs, the page's toast and the error pages.
  What the app keeps is its own: routes, policy, words and the tables below.
- **Error pages are the kit's** (`answerWithErrorPages()`, `31a`): a route answers a bare 404 or 403
  and the kit draws the page; `app/error-way.ts` sends everybody to _Na přehled_, since every reader
  has an account.
- **Semver**, `ukoly-v1.0.0` first (`scripts/release-version.ts`).
- **Islands only where the server cannot do it**: dragging, the row of the filter, which knows where
  it goes on and closes its pick of people, and the key a new board's name suggests. The filter needs
  none to change the board without a load: the shared runtime does that for any link and `GET` form. Every move and every order works as a form post
  without them, and a key is written by hand.
- **The order mode is the shared one** (log 0214): `ordering-items/` and `public/order-drag/` of
  `packages/ui`, `order.server.ts` of `packages/server-kit`. The move to the start is an option of it, which only
  Úkoly asks for, since a backlog is longer than Portál's or Publikace's lists. A drag on the board is
  Úkoly's own island (`actions/public/board-drag/`), since it knows the columns, the moves and their dialogs; what the
  board looks like meanwhile is the package's (`public/board-marks.ts`). It follows the pointer itself, a mouse alone,
  and the server tells it for each card what a drop into each column does (`actions/card-drops.ts`, log 0224).

## Identities

| Identity                                 | Used for                                                                | Never used for      |
| ---------------------------------------- | ----------------------------------------------------------------------- | ------------------- |
| The signed-in member (code flow + PKCE)  | proving who they are; their address and Google name on what they change | any Google API call |
| The group-membership script (its secret) | which of the boards' groups the address is in                           | anything else       |
| Portál (`SOURCE_SECRET_PORTAL`)          | asking what waits for an address                                        | anything else       |

**No app account.** Úkoly reads no directory, Drive or calendar and sends no mail, so there is no
`ukoly.app@` and no Workspace seat. Its own Internal OAuth client, not another app's, so a leak of
one app's secret does not touch another.

## Sign-in and groups

- **Every account on the domain may sign in** (`email_verified`, `hd` equal to
  `AUTHORIZED_DOMAIN`); what it sees is decided by its groups.
- **A request without a session tries a silent sign-in first**, by the kit's mechanism that every
  app shares (log 0171; [security.md](security.md#signing-in)).
- **A session lasts 7 days from sign-in, fixed**, as in the other apps; the kit's `sessions`
  table, which names the person by `email` (log 0104).
- **Groups through the kit** (`group-membership.server.ts`, `group-answers.server.ts`), as Portál
  asks them: `SCRIPT__Auth__Group_Membership` takes one address and one group per request, the
  secret in the body over HTTPS, and answers yes, no, unknown group or nothing. A person is asked
  about the group of every board, closed ones included, in parallel. A yes or a no is kept in the
  process for 10 minutes and asked again in the background from 5 on; a "don't know" for 1 minute,
  never in place of a settled answer that still holds, and _Zkusit znovu_ asks again at most every
  10 seconds. An unreachable script denies the boards without signing anybody out, and the page
  says so (`10c`); a group the script does not know opens nothing, for that board alone and without
  a word to its members. Taking solvers off a task asks the script itself, past the kept answers
  ([security.md](security.md#who-may-change-what), log 0223).
- **A person's tasks are read with their membership**, once for a request (`membership()`,
  `myTasks()`): the panel's count and the list at `/my` are one reading, so they cannot differ. What
  such a task is stands in `domain/my-tasks.ts`.
- **The script answers about any group of the domain**, so a board's group only has to exist there.
  Settings asks about the group at every save of a board and refuses one that is not on the domain, or
  that the script cannot answer about now (`20b`).
- **Administrators** are read on every request; removing one takes the right away at the next
  request and leaves the session, since an administrator is usually a member too. Nobody can remove
  themselves or the last one. The list, these rules and the steps of the
  three actions are the kit's (`sign-in/administrators.server.ts`, `administrator-steps.server.ts`),
  the section and the removal's dialog the UI package's, as in Portál (logs 0218, 0225).

## Data model

By the kit's conventions
([../../../packages/server-kit/docs/migrations.md](../../../packages/server-kit/docs/migrations.md)):
every table is `STRICT`, every row but the kit's session is keyed by a CUID the app makes
(`newRowId()`) or by the rows it joins, every reference is `TEXT`, an instant is UTC text
(`stamp()`), and the order of writing is `rowid`, never the ID. States are derived from timestamps,
never stored as enums, as in Žádosti. The migrations are the schema's one source, and
`app/data/schema.generated.ts` is written from them.

```mermaid
erDiagram
  BOARD ||--o{ TASK : holds
  BOARD ||--o{ DELETED_TASK : "remembers"
  TASK ||--o{ SOLVER : "taken on by"
  TASK ||--o{ TASK_LINK : carries
  TASK ||--o{ TASK_EVENT : history
  PERSON ||--o{ SOLVER : is
  PERSON ||--o{ TASK_EVENT : acted
  PERSON ||--o{ TASK : added
  PERSON ||--o{ BOARD : added
  PERSON ||--o{ DELETED_TASK : deleted
  PERSON ||--o{ SETTINGS_CHANGE : made

  BOARD {
    text id PK "a CUID"
    text key "spolek; at most 40, unique, closed boards included; used in URLs, never changed"
    text name "Spolek; at most 40, unique among open boards"
    text group_email "vsichni@…; unique among open boards, changeable"
    int next_number "numbers are never reused"
    text created_by FK "a person"
    instant created_at
    instant closed_at "read only once set"
  }
  TASK {
    text id PK "a CUID"
    text board_id FK
    int number "unique per board"
    text title "at most 120"
    text description "plain text, at most 4 000"
    date due_on "optional, Europe/Prague"
    int position "order in Zásobník and in K řešení; null elsewhere"
    text created_by FK "a person"
    instant created_at
    text form_hash "SHA-256 of the add form's one-time key and what it was sent with"
    instant ready_at "null: Zásobník"
    instant started_at "Rozpracováno"
    instant done_at "Hotovo"
    text done_note "the result; optional, at most 1 000"
    instant cancelled_at "Zrušeno"
    text cancel_reason "optional, at most 1 000"
    int version "raised by every change of the task"
  }
  SOLVER {
    text task_id PK, FK
    text person_id PK, FK
    instant taken_at
  }
  TASK_LINK {
    text id PK "a CUID"
    text task_id FK
    int position "1 to 5"
    text url "https only, at most 2 000"
    text label "optional, at most 80"
  }
  TASK_EVENT {
    text id PK "a CUID"
    text task_id FK
    text kind "created, edited, readied, backlogged, taken, let_go, removed, started, stopped, done, reopened, cancelled, restored"
    text person_id FK "who did it"
    text detail "JSON or null: what the history shows beside the kind"
    instant at
  }
  DELETED_TASK {
    text id PK "a CUID"
    text board_id FK
    int number "unique per board"
    text deleted_by FK "a person"
    text reason "required, at most 1 000"
    instant deleted_at
  }
  PERSON {
    text id PK "a CUID; what forms and addresses name"
    text email "unique"
    text display_name "from Google at each sign-in"
    instant first_seen_at
  }
  ADMINISTRATOR {
    text id PK "a CUID; names the row in an address"
    text email "unique"
    text added_by "email; null for the first, from INITIAL_ADMIN_EMAIL"
    instant added_at
  }
  SETTINGS_CHANGE {
    text id PK "a CUID"
    instant at
    text person_id FK "who made it"
    text field "administrator, or a board's ID with -name or -group"
    text old_value "null: there was none"
    text new_value "null: there is none any more"
  }
```

The tables are `boards`, `tasks`, `solvers`, `task_links`, `task_events`, `deleted_tasks`, `people`,
`administrators` and `settings_changes`, beside the kit's `sessions` (log 0104) and `data_table_migrations`.
`administrators` is as in Portál, by address, since an administrator is named before they first sign
in. The first migration makes `people`, `administrators`, `sessions` and `boards`, the second
`tasks`, `solvers`, `task_links` and `task_events`, the third `deleted_tasks`, the fourth `settings_changes`.

- **The state** is read by precedence, not by time: _Zrušeno_ if `cancelled_at` is set, else
  _Hotovo_ if `done_at`, else _Rozpracováno_ if `started_at`, else _K řešení_ if `ready_at`, else
  _Zásobník_. `CHECK`s hold the chain — `done_at` needs `started_at`, `started_at` needs
  `ready_at` — and a cancelled task carries no `done_at`. Moving back clears the later ones
  (stopping, or losing the last solver by letting go or by being taken off, clears `started_at`;
  reopening `done_at`, `done_note` and `started_at`, back to the
  backlog `ready_at` and the solvers); cancelling keeps the others and deletes the solvers;
  restoring clears all four and `cancel_reason`, so the task returns to the backlog. `ready_at` is
  stamped anew each time a task comes back to _K řešení_ (stopped, reopened, or left by its last
  solver), since the page says since when it has been there. Every change of
  state or solver writes its `task_events` row in the same transaction.
- **Who may make which move is one table**, `domain/task-moves.ts`: the page offers by `canMove()`
  what the transaction then checks by it (log 0221).
- **The order is a plain `position`**, as Portál's links have it, rewritten to 1…n for one column
  when a task in it moves; a column holds tens of tasks. Only the backlog and _K řešení_ have one:
  a `CHECK` holds it `NULL` exactly while `started_at` or `cancelled_at` is set. A task that comes
  into a column gets the highest position plus one; one that goes back to the backlog, moved back or
  restored, the lowest minus one. A card dropped at a place gets that place, which rewrites its new column. _Rozpracováno_ is ordered by `started_at`, _Hotovo_ by `done_at`,
  newest first.
- **_Hotovo_ shows what was finished in the last 30 days, counted in days in Prague**
  (`domain/done-period.ts`), so that nothing leaves a board in the middle of a day. The archive takes
  over at the same boundary, so no finished task is on both and none is missing between them.
- **The archive reads a board's finished and cancelled tasks and searches them in memory**
  (`archived-tasks.server.ts`): the titles are compared folded, without case and diacritics, which SQLite
  cannot do, and three years of one board are hundreds of short rows. A cancelled task has no solvers any
  more, so the archive names those its last `cancelled` event let go. A result or a reason is cut to 100
  characters there, since its row leads to the whole of it on the task's page.
- **A move carries the order the person saw**: the IDs of the column's tasks, top to bottom, in the
  form (`order-form/`), which is empty for an empty column. `moveTo()` compares them with the column
  as it is inside the transaction that writes, and nothing is written when they differ (log 0162). A move in the order mode
  carries the order of its column, and so does a drag within it. A drag into the backlog or _K řešení_ from any other
  column carries the order of the column it lands in and the place, and not that of the column it leaves, which does not
  decide where it lands. When such a move stops at a dialog (`14e`), its address and then its form carry them on. A move whose place is fixed, a
  button on the task's page or a drag on a filtered board, carries none: the end or the top is the
  same whatever the order.
- **The order mode is offered by the rule that draws it** (`hasOrderMode()` in `domain/column-order.ts`): an open board without a
  filter, to a member, for a column of two tasks or more. Anybody else sees the board at the same address, so an old
  link never fails. A task that left the column while it was being ordered cannot be moved, and its place takes the
  link that ends the mode.
- **Ordering is no change of the task.** It leaves `version` alone, so it never refuses an edit
  somebody is writing, and writes no event. A change of column does both, whichever way it was made.
- **A person is a row with an ID of its own**, as in Žádosti. Solvers, events, authors and deleted
  rows name the ID, and so does whatever a browser sends: the filter's `?solver=`, the form that
  takes solvers off. So no address reaches a URL or the request log. The name shown is the latest
  from Google, so a renamed member reads right everywhere. Only `sessions` and `administrators`
  name the address, and a change of the administrators holds the one it was about.
- **An event's `detail`** holds the fields an edit changed, with the previous title and description
  and the deadline before and after; the result a task was finished with and the reason it was cancelled for, which outlive
  `done_note` and `cancel_reason`; the people a cancellation or a return to the backlog let go, and
  whom a removal took off, by ID; and whether a task was added as ready. What an act causes by itself is told by its own
  event: a task taken from the backlog, or one that lost its last solver, moves without a second one.
  Every ID in a `detail` is a solver's, whose `taken` event of the same task names them in
  `person_id`, so nobody a history shows is ever swept.
- **A change carries the `version` it was made on.** The transaction reads the task first and writes
  only on the same version; another one means somebody was first, and the page shows the task as it
  is now, its form keyed by the task and the version so that nothing typed over an older one is left
  in a field. An edit that says what the task holds already writes nothing and is not refused, nor is
  a move sent twice: the version is one higher than the form's and the last event is that move by the
  same person, with the same text. A refused move leads to the task's page, which says once who was
  first (`13g`), or for a dragged card back to the board, which says that nothing was saved (`12d`); a result or a reason written with it comes back on that page as text to copy.
  Taking on and letting go carry none, since two people taking a task at once are both right: they
  are idempotent, and the transaction refuses them, the same way, when the task's state no longer
  allows them (_Hotovo_, _Zrušeno_; letting go in _Zásobník_ has nobody to let go). They raise the
  version, since they can move the task.
- **A deleted task leaves a `deleted_tasks` row**: its board, number, who deleted it, when and why,
  nothing of its content. The board's archive shows it by the day of the deletion, so a number missing
  from the sequence is explained; a search leaves it out, since there is no title to look in, and says
  so. It goes with the board, whose deletion deletes it first, as it does the tasks. A task whose three years
  are over leaves no such row, so its number is then missing without a word.
- **A change of Settings is a row of `settings_changes`** (`packages/server-kit/settings-changes/`), one
  for each value, kept for good. `app/domain/settings-fields.ts` names the fields. A board's name stands
  under it from its adding to its closing, so an added board is a name and a group that were not there
  before, and a closed one a name that is there no more. The field holds the board's ID, since its key is
  free again once the board is deleted; a row about its group calls the
  board by the name it had after that save, which its later rows tell even then.
- **A deletion is a change like the others** (log 0226): it carries the version, so a task somebody has just
  changed stays, with the reason handed back, and the same form sent twice ends as one sent once. A step on a
  task that was deleted meanwhile leads to the list it was made from, which says so (`13g`); a step made
  on the task's own page answers 404, since that page is gone, and so does _Obnovit_ in the toast after a
  cancellation, whose address names no list.
- **What is deleted leaves the files too**, as in Žádosti and Publikace: the database is opened with
  `isErasingDeleted`, and `eraseDeletedRows()` writes the file anew and empties the write-ahead log
  after an administrator deletes a task and at the end of every run of the nightly retention, which
  so finishes what an earlier one left.

## Routes

| Path                                                                               | What                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/sign-in`                                                                         | the sign-in card (`10a`)                                                                                                              |
| `/sign-in/google`, `/sign-in/google/callback`                                      | to Google and back                                                                                                                    |
| `POST /sign-out`                                                                   | ends the session                                                                                                                      |
| `/`                                                                                | the overview: what the person works on and their boards with how many tasks wait on each, closed ones last and without counts (`10d`) |
| `/my`                                                                              | _Moje úkoly_ (`16a`)                                                                                                                  |
| `/boards/{key}`                                                                    | the board (`11a`); `?solver=` filters it, `?order=backlog` or `=ready` orders it (`12a`)                                              |
| `/boards/{key}/archive`                                                            | the archive (`17a`), searched by `?q=`, in pages by `?page=`                                                                          |
| `/boards/{key}/tasks/new`                                                          | add a task (`15a`), which then opens                                                                                                  |
| `/boards/{key}/tasks/{number}`                                                     | a task with its history (`13a`)                                                                                                       |
| `/boards/{key}/tasks/{number}/edit`                                                | edit it (`15c`)                                                                                                                       |
| `…/finish`, `…/cancel`, `…/remove-solver`, `…/delete`, `…/backlog`                 | a dialog at its own address (`14a`–`14e`) and the form it sends                                                                       |
| `POST …/take`, `…/let-go`, `…/ready`, `…/start`, `…/stop`, `…/reopen`, `…/restore` | the changes that ask nothing                                                                                                          |
| `POST …/move?order=`                                                               | a move within the column `?order=` names, in the order mode or by a drag on the board                                                 |
| `/settings`                                                                        | boards and administrators (`20a`)                                                                                                     |
| `/settings/changes`                                                                | every change of them: who, when, from what to what (`20e`)                                                                            |
| `/settings/boards/new`, `/settings/boards/{key}/edit`, `…/close`                   | the boards' dialogs (`20b`, `20c`)                                                                                                    |
| `POST /settings/admins`, `/settings/admins/{id}/remove`                            | add an administrator, remove one (`20c`)                                                                                              |
| `/api/v1/portal/waiting`                                                           | the source answer for Portál, signed                                                                                                  |
| `/manual`, `/favicon.svg`, `/favicon.ico`                                          | the kit's `serveManual()` and `serveFavicons()`, above the session                                                                    |

`…/restore` takes the task's version from its form or, from the toast over the board, from
`?version=`: the toast holds an address and no fields.

A step from a card on the board (_Vezmu si to_, _Začít_, _Hotovo_) is sent with `?from=board` and
the board's `?solver=`, one from _Moje úkoly_ (_Začít_, _Hotovo_) with `?from=my`. The dialog of
_Hotovo_ then stands over that list. The step leads back to it, and one the task does not take leads
to the task's page, which says why (`13g`). A step without `from` leads to the task's page.

A card dragged on the board adds `by=drag` to `?from=board`. The board then marks the card where it landed, with a toast
only on a filtered board, and also says itself that a move was refused. The question of _Do zásobníku_ gets the place in
its address, `?to=` and `?seen=`, the IDs of the column's tasks.

`?solver=` holds `me`, `none` alone, or a person's ID, repeated for more people; an ID that names
nobody is skipped. Somebody chosen who has no task left on the board stays in the pick with a zero as
long as the history of the board's tasks names them; any other ID is one that names nobody, so the
filter tells no name the board does not hold (log 0220). `me` is whoever opens the address, so it can be sent to somebody else.

Every page but the sign-in, the manual and the API needs a session, and Settings needs an
administrator. A board's pages ask `boardAccess()`: its members and every administrator read it. A
board the person may not read, a task on it and Settings for anybody else answer 404, not 403, the
same as an address that does not exist (`31a`). While some board's group cannot be checked, a
board's address the person has no right to that holds now, an unknown key included, gets a page that
says so and names no board (`10c`), so an outage does not tell which keys exist; a form sent then
comes back on it as text to copy, and _Zkusit znovu_ sends it again. An administrator
who is not a member reads a board and deletes from it; every other change needs membership.

## The source API for Portál

Portál's contract ([../../portal/docs/architecture.md](../../portal/docs/architecture.md#sources)),
answered by Úkoly's rules: the boards of the address's groups, asked of the group-membership
script as at sign-in, the open boards' alone.

```
POST /api/v1/portal/waiting                 HMAC envelope, SOURCE_SECRET_PORTAL
{ "email": "jana.novakova@vednemesicnik.test" }
→ { "cards": [
    { "kind": "my-tasks",   "count": 3, "dueOn": "2026-12-15", "href": "https://ukoly…/my" },
    { "kind": "free-tasks", "count": 7, "href": "https://ukoly…/" } ] }
```

Counts, a day and a link; never a title. `my-tasks` is what waits for the person; `free-tasks`
is a progress card of their boards, the same number for every member of the same boards. `dueOn` is
the nearest deadline, left out when no task has one.

The kit's `answerPortalWaiting()` reads the call, refuses it and logs it; whom a card is shown and
what it counts are Úkoly's:

- an address in no open board's group gets an empty list;
- a member gets both cards, with a count of 0 where nothing waits;
- **a board whose group cannot be checked is left out of both counts, and with no board checked the
  list is empty.** While an open board is left out so, a card that would count 0 is left out too. The
  contract has no way to say "don't know": anything but a 2xx pauses the source for every address,
  and a 0 would claim what the app does not know. A group the script does not know is no such board:
  it opens nothing, here as on the pages.

## Background work

One job in the app's process, `jobs/retention.server.ts`, by the kit's `startPeriodicJob()`: once at
the start and then every 24 hours, as in Portál. There is no page of jobs. Its steps go in this order,
since the sessions and the tasks may be the last to name a person, and the files are erased last:

| Step             | Does                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Expired sessions | deletes them                                                                                                                               |
| Tasks and boards | deletes the tasks done or cancelled 3 years ago with their links, solvers and events, and a board closed 3 years ago with everything on it |
| People           | deletes a person no task, solver, event, deleted row, board, change of Settings, administrator or session names                            |
| The files        | writes the database's file anew and empties the write-ahead log, whether this run deleted anything or not                                  |

- **The three years are counted in whole days in Prague** (`domain/retention.ts`): what ended on 30 June 2026
  goes on 30 June 2029, whatever the hour of the run, and Settings names that day in a closed board's row by the
  same rule. Each condition stands in its `DELETE` and asks about the present day, so a run the app missed is
  made up for by the next one.
- **The list of administrators names also who added each of them**, so that person stays while it does.
- **A person first seen in the last hour is left to the next run**, as a sign-in writes them a moment
  before their session. One who comes back in the very moment their row goes is asked to sign in again.
- **A step that fails ends the run.** It is logged under `[jobs]` and reported, and the next run starts from
  the first step. A file another process holds is such a failure.

No Apps Script job talks to Úkoly.

## Configuration

`UKOLY_<name>` in production; `createUkoly` refuses to start without the required ones.

| Group      | Variables                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Sign-in    | `APP_ORIGIN`, `AUTHORIZED_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `INITIAL_ADMIN_EMAIL` |
| Groups     | `GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET`                                                              |
| Source API | `SOURCE_SECRET_PORTAL`, at least 32 characters; while it is unset the path answers 404                                 |
| Storage    | `DATABASE_PATH`, `./db/ukoly.sqlite` by default                                                                        |
| Host       | `NODE_ENV`, the host's own; `PORT` only where `server.ts` serves the app alone                                         |
| Build      | `VERSION`, `COMMIT`, set by the image as `UKOLY_VERSION` and `UKOLY_COMMIT`                                            |

On Portál's side the source is `SOURCE_URL_UKOLY` and `SOURCE_SECRET_UKOLY`.

## Testing without Google

As Portál: a fake app on the kit's fakes of the sign-in and the group-membership script, bound to
`127.0.0.1`, with `/_fake` to switch who signs in, which groups they are in and how the script
answers; the suite uses the same fakes.
