# Security and privacy

What Úkoly protects, from whom, and how. Read it with [architecture.md](architecture.md).

**Status: describes `ukoly-v1.0.0`** (#1842), designed on 1 and 26 Dec 2026. Where Úkoly does
what Publikace, Žádosti or Portál does, the control is theirs
([../../publikace/docs/security.md](../../publikace/docs/security.md),
[../../zadosti/docs/security.md](../../zadosti/docs/security.md),
[../../portal/docs/security.md](../../portal/docs/security.md)) and is only named here. **No path but
the sign-in and the manual at `/manual` answers a person without a session.**

## What is worth protecting

| Asset                                                                                           | Why it matters                                                                                            | Where it lives                                                |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| The tasks of a board                                                                            | the association's internal matters: money, partners, people, plans; a board's group only should read them | `tasks`, `task_links`, `task_events`                          |
| The record of who did what                                                                      | a solver, a cancellation, a deletion: the history the members trust                                       | `solvers`, `task_events`, `deleted_tasks`                     |
| The changes of Settings                                                                         | who could see a board when, and who let them                                                              | `settings_changes`                                            |
| Sessions, administrators, the boards' groups                                                    | decide who reads and changes every board                                                                  | `sessions`, `administrators`, `boards`                        |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET`, `SOURCE_SECRET_PORTAL` | forge a session, ask about group membership, ask what waits for any address                               | `.env` locally, `fly secrets` as `UKOLY_<name>` in production |

What the app does **not** hold is part of the design: no Google token, no password, no right in
Workspace, no field for a person outside the domain, no mail it could send.

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    MEM["Member<br/>session cookie"]
    PORTAL["Portál's server<br/>its secret"]
  end
  subgraph Host["Fly.io machine, one process"]
    HOST["The host<br/>routes by Host"]
    APP["Úkoly<br/>createUkoly(environment)"]
    DB[("SQLite<br/>on the volume")]
  end
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    GM["Group-membership script"]
  end
  MEM -- "session cookie, CSRF; /sign-in, /manual without one" --> HOST
  PORTAL -- "HMAC envelope" --> HOST
  HOST -- "ukoly.vednemesicnik.cz" --> APP
  APP --> DB
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
```

## Threats and controls

### Signing in

As Portál, by the kit: Google's code flow with `state` and PKCE (S256), userinfo over the back
channel, `email_verified` and `hd` equal to `AUTHORIZED_DOMAIN`, Úkoly's own Internal OAuth client. A
session lasts 7 days from sign-in, fixed; the cookie is `HttpOnly`, `SameSite=Lax`, `Secure`,
host-only on `ukoly.vednemesicnik.cz`; the id is rotated at sign-in and sign-out, and sign-out is a
`POST`. The domain is enough to sign in and gives nothing: what a person sees comes from their
groups.

**Silent sign-in**, as in every app (log 0171). A request that needs a sign-in and has none goes to
Google first with `prompt=none` and `hd`, through the same client and the same checks. The request
that finds the sign-in expired goes to the sign-in screen with that message, and only a later one may
sign in silently. None is made in the 7 days after a sign-out here, until a sign-in by choice, and at
most one in 10 minutes; both are kept by one signed `HttpOnly` cookie, `ukoly_choose_account`. Every
other answer ends on the sign-in screen without a message.

### Who sees which board

- **Membership is the group's, asked again every 10 minutes**, fail-closed: an unreachable script
  denies the boards, never grants them, and the page says the check failed rather than that the
  person has none. The script takes the address, one group and its secret in the body over
  HTTPS, the contract every app uses. It answers about any group of the domain, so a leaked secret
  could ask about each, one address and one group at a time, but could list neither groups nor
  members; the remedy is a new secret in the script and in every app that calls it. A person removed from a
  group loses the board within 10 minutes, a suspended or deleted account at the end of its session at
  the latest, since it cannot sign in again.
- **Settings refuses a group that is not on the domain**, at every save, and one the script cannot
  answer about now, so no board is saved that opens to nobody. A group deleted later is flagged on
  the board's row (`20d`).
- **Every query is scoped by the board.** A task is found by board key and number, and the
  board's membership is checked before the task is read; there is no route by a task's database id.
  A task, its archive entry or its history on a board the person is not a member of answers 404,
  the same as a task that does not exist, so its existence leaks nothing. While some board's group
  cannot be checked, both get the same page that says so (`10c`).
- **_Moje úkoly_ and its count hold only tasks of the open boards whose group the person is in now**,
  whatever they solve elsewhere, and an administrator gets nothing more there. While a group cannot be
  checked, its board's tasks are left out and the page says that some may be missing.
- **A closed board is read only** for its members and for administrators; the server refuses every
  change on it, not only the screen.
- **Administrators read every board**, because they set the boards up and delete what must not
  be there; on an open board whose group they are not in they change nothing else. Their list is read
  on every request, so a removed administrator loses the right at the next one.
- **The group addresses are not secret, the groups' members are.** The app never lists a group's
  members; it only asks whether one address is in it. The filter by solver (`11c`) offers only
  whoever is looking and people whose names already stand on the board's tasks, and an ID in the address gets a name only when the
  history of the board's own tasks holds that person.
- **No address in a URL.** A person and an administrator are named by their row's ID, in the filter,
  in every dialog and in every form, so an address reaches neither the request log, nor the
  browser's history, nor a link somebody sends. The archive's search is left out of the request log,
  since people search by names (the app's `redaction` for the kit's `logRequests()`).
- **`/manual` is open to anybody**: a static page with screenshots of fictional data, served above
  the session, so it sets no cookie and reads nothing from the database. It answers `noindex`, so a search
  engine leaves it out.

### Who may change what

- **Members order, edit, cancel, restore and reopen; only solvers start and finish** (product
  decision 4). The rule is checked on the server inside the transaction that makes the change.
- **A person takes on and lets go only themselves.** No form takes another address as a solver
  (product decision 2), so a name on a task is always that person's own act.
- **Every change of Settings is recorded** in `settings_changes`: a board added, renamed, given another
  group or closed, an administrator added or removed, with the old and the new value, who and when, in the
  transaction of the change itself. A refused change and a save that changes nothing leave no row. An
  administrator reads it at `/settings/changes`, anybody else gets 404, and nothing in the app deletes it,
  so it outlives the board. Two changes nobody makes by hand are not in it: the first administrator from
  `INITIAL_ADMIN_EMAIL` and a board deleted 3 years after it was closed.
- **Deleting is an administrator's**, also on a board whose group they are not in; to anybody else
  the question answers 404, and its form leads home saying that the right is gone, as a form of Settings
  does. The transaction that deletes checks that the person still administers, the board is open and
  the task unchanged. The task's rows go, and a deleted-task row keeps the board,
  the number, who deleted it, when and why — nothing of the content — so the record does not
  lose the deletion itself.
- **Only solvers who have left the group can be taken off**, one or several at once. The membership
  service is asked about each of them at that moment, never the answers kept for the pages, which may
  be ten minutes old and outlive a failure of the service. One who is still in the group, or one the
  service does not answer about, stops the whole removal. Only the task's own solvers can be asked
  about, each named in the form by the ID of their row, so the dialog is no way to try other
  addresses (log 0223).
- **Every change of a task writes its event** in the same transaction, so the history cannot fall
  behind what it records. Ordering is no change of a task and leaves none (product decision 14).
- **A change made on an older state is refused**: an edit and an action carry the task's `version`,
  an ordering move the order the person saw. Taking on and letting go carry neither; the transaction
  checks that the task's state still allows them. A result or a reason written on such a state is
  handed back on the page, to be copied, and is kept nowhere.
- **CSRF**: `Origin` against `APP_ORIGIN` and a token in the session, on every form and on the
  posts the dragging island makes.

### What members write

- **Plain text everywhere.** Titles and descriptions are rendered through JSX, never as HTML; an
  `https://` address in a description becomes a link by the server's own matching, never by
  rendering what was typed.
- **Links are `https://` only**, checked on the server; `javascript:`, `data:` and plain
  `http://` are refused. Every link opens with `rel="noopener noreferrer"`, and the app sets
  `Referrer-Policy: same-origin`, so a linked site never learns a task's address.
- **Sizes are capped** before anything is stored (product § A task); a form over the cap is
  refused whole. No form over 256 KiB is read at all and it answers 413: the largest, a task with
  its description and five links, takes at most about 170 KiB once URL-encoded, at 12 bytes for a
  character. Úkoly takes no uploads.
- **Personal data of outsiders** has no field, and the add form says not to write it into a task;
  a task that carries it anyway is the administrator's to delete while its board is open.

### The source API

The kit's `answerPortalWaiting()`, as in every source: an HMAC-SHA256 envelope over the timestamp and
the payload, compared in constant time, more than 5 minutes off refused, the signature checked before
the payload is parsed, a body over 4 KiB refused, and 404 while `SOURCE_SECRET_PORTAL` is unset. It
answers counts, a day and a link, never a title, and the boards are those of the asked address's
groups, so Portál learns nothing the person could not see. The log names the caller and the outcome,
never the asked address.

### Startup and configuration

As Publikace: production is the default and never falls back, the fake app binds only to
`127.0.0.1`, `.env` is never opened by tools or agents, and the repository holds only fictional
data on the `.test` domains.

## Accepted risks

- **Every member may cancel or edit any task of their board.** A volunteer group without a
  coordinator; the history names who did it, keeps the title, description and deadline an edit replaced,
  and cancelling is undone by restoring.
- **A member sees a board for up to 10 minutes after leaving its group**, as in Publikace.
- **The web's process holds Úkoly's secrets**, as it holds the other apps' (log 0084).
  Úkoly adds little to that reach: no Google token and no mail.
- **What members write is theirs to keep sensible.** The app caps sizes and escapes everything; it
  cannot stop a member writing a sensitive thing into a task their group then reads.
- **Nobody deletes a task on a closed board from the app**, administrators included, until the board
  goes 3 years later. What must not be there is deleted before the board is closed, or by hand in the
  database.
- **What an administrator or the nightly retention deletes stays in the backups.** In the database's
  files nothing of it is left
  (`isErasingDeleted`, `eraseDeletedRows()`); Fly's snapshots hold it 5 days more and an uploaded backup up to 2 years
  (`docs/_manual-database-backup.md`). Žádosti leaves donation requests, enrolments and
  membership applications out of the uploaded backups; Úkoly cannot, since the tasks are all it has to restore. The add form is what keeps
  outsiders' data out.

## Personal data

| Data                                                                                              | Whose                                      | Why it is kept                                              | Kept until                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Address and Google name                                                                           | members and editors-in-chief on the domain | who added, took on and changed a task, who changed Settings | until the next daily run once nothing kept names them: a task, a solver, an event, a deleted-task row, a board, a change of Settings, the list of administrators (who each is and who added them) or a session |
| Solvers and history                                                                               | the same                                   | the record of who did what                                  | with the task: 3 years after done or cancelled, or with its board                                                                                                                                              |
| Deleted-task rows, a board's author                                                               | administrators                             | who deleted a task and why, who added a board               | with the board: 3 years after it was closed                                                                                                                                                                    |
| Changes of Settings: a board's name and group, an administrator's address, old and new, who, when | administrators, former ones too            | who could see and administer what when                      | for good                                                                                                                                                                                                       |
| What members write into a task                                                                    | the association; sometimes about people    | the task                                                    | with the task                                                                                                                                                                                                  |
| Sessions                                                                                          | anyone who signed in                       | sign-in                                                     | within a day of expiring                                                                                                                                                                                       |
| Logs                                                                                              | operations                                 | requests and errors                                         | 30 days, no session ids, addresses masked                                                                                                                                                                      |

The association is the controller; the people whose data it is are on its domain and work with
it. No separate privacy page: the add form says what not to write into a task.
