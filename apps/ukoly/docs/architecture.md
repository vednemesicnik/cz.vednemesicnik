# Architecture

How Úkoly will be built and how it talks to Google and the other apps. What it does:
[product.md](product.md); what it protects: [security.md](security.md).

**Status: draft of 1 Dec 2026**, nothing built. It follows Žádosti
([../../zadosti/docs/architecture.md](../../zadosti/docs/architecture.md)) and Publikace wherever Úkoly
needs the same thing, so what is said there about the host holds here unless this document says
otherwise.

## Context

```mermaid
flowchart LR
  M["Member on the domain"] -- "session cookie" --> HOST
  subgraph Fly["Fly.io · cz-vednemesicnik, one process"]
    HOST["Front server<br/>routes by Host"]
    APP["Úkoly<br/>Remix 3, Node 26, SQLite"]
    PORTAL["Portál<br/>(designed, not built)"]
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

As Žádosti:

- **Remix 3**, server rendering, **Node 26** (`Temporal`, `node:sqlite`, type stripping), the
  tools of Publikace (oxlint, oxfmt, `remix test`, `remix doctor`).
- **`createUkoly(environment, { reportError })`** in `app/ukoly.server.ts`, the whole app as
  `{ fetch, close }`, behind the host on `ukoly.vednemesicnik.cz`: variables `UKOLY_<name>`, its
  database `/data/ukoly.sqlite` beside the others and in the host's backup, errors in Sentry
  tagged `app: ukoly`, a refused configuration leaving only its host answering 503.
- **The design system and the page shell from `packages/ui`**, the server code from
  `packages/server-kit`: the asset server, the database's opening and migrating, the environment
  rule, the release gate, the Google sign-in and the session, and the signed envelope once
  Žádosti has moved it there (#1178).
- **Semver**, `ukoly-v1.0.0` first (`scripts/release-version.ts`), the whole app behind its release
  gate until then.
- **Islands only where the server cannot do it**: dragging a card, and the filter that does not
  reload the board. Every move and every order works as a form post without them.

## Identities

| Identity                                   | Used for                                                                | Never used for          |
| ------------------------------------------ | ----------------------------------------------------------------------- | ----------------------- |
| The signed-in member (code flow + PKCE)    | proving who they are; their address and Google name on what they change | any Google API call     |
| The group-membership script (its secret)   | which of the boards' groups the address is in                          | anything else           |
| Each caller of the source API (its secret) | Portál asking what waits for an address                                 | anything else           |

**No app account.** Úkoly reads no directory, Drive or calendar and sends no mail, so there is no
`ukoly.app@` and no Workspace seat. Its own Internal OAuth client, not Publikace's or Žádosti's, so a
leak of one app's secret does not touch another.

## Sign-in and groups

- **Every account on the domain may sign in** (`email_verified`, `hd` equal to
  `AUTHORIZED_DOMAIN`); what it sees is decided by its groups.
- **A session lasts 7 days from sign-in, fixed**, as in Publikace and Žádosti; the kit's `sessions`
  table, keyed by `email` (log 0104).
- **Groups as Publikace asks them**, through its client (`createMembershipCheck`, which moves
  into the server kit when Úkoly first needs it): `SCRIPT__Auth__Group_Membership` takes one
  address and one group per request, the secret in the body over HTTPS, and answers yes, no or
  unavailable. A person is asked about every open board's group, in parallel — two requests
  today — and the answers are kept in the process for 10 minutes, refreshed in the background
  from five minutes on. An unreachable script denies the boards without signing anybody out,
  says so on the page and asks again after a minute. The script answers only for groups in its
  own `allowedGroups`, so every board's group has to be added there too; Settings says so when a
  board is added.
- **Administrators** are read on every request; removing one takes the right away at the next
  request and leaves the session, since an administrator is usually a member too. The last cannot
  be removed.

## Data model

States are derived from timestamps, never stored as enums, as in Žádosti.

```mermaid
erDiagram
  BOARD ||--o{ TASK : holds
  BOARD ||--o{ DELETED_TASK : "remembers"
  TASK ||--o{ SOLVER : "taken on by"
  TASK ||--o{ TASK_LINK : carries
  TASK ||--o{ TASK_EVENT : history
  PERSON ||--o{ SOLVER : is
  PERSON ||--o{ TASK_EVENT : acted

  BOARD {
    int id PK
    text key "spolek; unique, lower case, used in URLs"
    text name "Spolek"
    text group_email "vsichni@…; unique among open boards, changeable"
    int next_number "numbers are never reused"
    instant created_at
    instant closed_at "read only once set"
  }
  TASK {
    int id PK
    int board_id FK
    int number "unique per board"
    text title "at most 120"
    text description "plain text, at most 4 000"
    date due_on "optional, Europe/Prague"
    text rank "fractional index within its column"
    text created_by FK "email"
    instant created_at
    instant ready_at "null: Zásobník"
    instant started_at "Rozpracováno"
    instant done_at "Hotovo, with done_note"
    instant cancelled_at "Zrušeno, with cancel_reason"
    int version "raised by every change"
  }
  SOLVER {
    int task_id FK
    text email FK
    instant taken_at
  }
  TASK_LINK {
    int id PK
    int task_id FK
    text url "https only"
    text label "optional"
  }
  TASK_EVENT {
    int id PK
    int task_id FK
    text kind "created, edited, readied, backlogged, taken, let_go, removed, started, stopped, done, reopened, cancelled, restored"
    text actor_email FK
    text detail "JSON: the fields edited with the previous title and description; the reason; whom removed"
    instant at
  }
  DELETED_TASK {
    int board_id FK
    int number
    text deleted_by "an administrator's email"
    text reason
    instant deleted_at
  }
  PERSON {
    text email PK
    text display_name "from Google at each sign-in"
    instant last_seen_at
  }
```

Beside them stand the kit's `sessions`, `administrators` as in Žádosti, and Settings.

- **The state** is read by precedence, not by time: _Zrušeno_ if `cancelled_at` is set, else
  _Hotovo_ if `done_at`, else _Rozpracováno_ if `started_at`, else _K řešení_ if `ready_at`, else
  _Zásobník_. `CHECK`s hold the chain — `done_at` needs `started_at`, `started_at` needs
  `ready_at` — and a cancelled task carries no `done_at`. Moving back clears the later ones
  (stopping clears `started_at`, reopening `done_at`, `done_note` and `started_at`, back to the
  backlog `ready_at` and the solvers); cancelling keeps the others and deletes the solvers;
  restoring clears all four, so the task returns to the backlog. Every move writes a `TASK_EVENT`
  in the same transaction, and so does every solver taken off.
- **The order** is a fractional index (`rank`), so moving one task rewrites one row. A task readied
  or taken from the backlog goes to the bottom of _K řešení_, one moved back goes to the top of
  the backlog; a drag puts it where it is dropped. _Rozpracováno_ is ordered by
  `started_at`, _Hotovo_ by `done_at`, newest first.
- **People are rows by address.** Solvers and events name the address; the name shown is the
  latest from Google, so a renamed member reads right everywhere.
- **A change carries the `version` it was made on.** The update is one statement with
  `WHERE version = ?`; no row changed means somebody was first, and the page shows the task as it
  is now. Taking on and letting go are idempotent and need no version, but they raise it, since
  they can move the task.
- **A deleted task leaves a `DELETED_TASK` row**: its board, number, who deleted it, when and why,
  nothing of its content. The board's archive shows it, so a number missing from the sequence is
  explained. It goes with the board's retention.

## Routes

| Path                                  | What                                                       |
| ------------------------------------- | ---------------------------------------------------------- |
| `/`                                   | the person's boards and _Moje úkoly_                       |
| `/boards/{key}`                       | the board: backlog and the three columns                   |
| `/boards/{key}/tasks/new`             | add a task                                                 |
| `/boards/{key}/tasks/{number}`        | a task, its history, and the forms that change it          |
| `/boards/{key}/archive`               | cancelled tasks, done ones older than 30 days, deleted rows |
| `/my`                                 | _Moje úkoly_                                               |
| `/admin/settings`                     | boards, administrators                                     |
| `/api/v1/portal/waiting`              | the source answer for Portál, signed                       |

Every page but the sign-in and the API is behind `requireMember(board)` or
`requireAdministrator()`; a board the person is not a member of answers 404, not 403. An
administrator who is not a member reads a board and deletes from it; every other change needs
membership.

## The source API for Portál

Portál's contract ([../../portal/docs/architecture.md](../../portal/docs/architecture.md#sources)),
answered by Úkoly's rules: the boards of the address's groups, asked of the group-membership
script as at sign-in.

```
POST /api/v1/portal/waiting                 HMAC envelope, SOURCE_SECRET_PORTAL
{ "email": "jana.novakova@vednemesicnik.test" }
→ { "cards": [
    { "kind": "my-tasks",   "count": 3, "dueOn": "2026-12-15", "href": "https://ukoly…/my" },
    { "kind": "free-tasks", "count": 7, "href": "https://ukoly…/" } ] }
```

Counts, a day and a link; never a title. `my-tasks` is what waits for the person; `free-tasks`
is a progress card of their boards, the same number for every member. `dueOn` (the nearest
deadline) is an optional field the contract gains beside `oldestAt`, written into Portál's
architecture in the same change. Built when Portál can ask, not in the first version.

## Background work

All in the app's process:

| Work             | When        | Does                                                                     |
| ---------------- | ----------- | ------------------------------------------------------------------------ |
| Retention        | every night | deletes tasks done or cancelled more than 3 years ago, and every task and deleted-task row of a board closed more than 3 years ago |
| Expired sessions | every night | deletes them                                                             |
| People           | every night | deletes a person no task, solver or event names and with no session      |

No Apps Script job talks to Úkoly.

## Configuration

`UKOLY_<name>` in production; `createUkoly` refuses to start without the required ones.

| Group      | Variables                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Sign-in    | `APP_ORIGIN`, `AUTHORIZED_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `INITIAL_ADMIN_EMAIL` |
| Groups     | `GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET`                                                              |
| Source API | `SOURCE_SECRET_PORTAL`, optional until Portál asks                                                                     |
| Storage    | `DATABASE_PATH`                                                                                                        |
| Build      | `VERSION`, `COMMIT`, set by the image                                                                                  |

## Testing without Google

As Žádosti: a fake app on fakes of the sign-in and the group-membership script, bound to
`127.0.0.1`, with `/_fake` to switch who signs in and which groups they are in; the suite uses
the same fakes.
