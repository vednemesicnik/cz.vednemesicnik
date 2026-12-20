# Security and privacy

What Úkoly protects, from whom, and how. Read it with [architecture.md](architecture.md).

**Status: draft of 1 Dec 2026**, nothing built. Where Úkoly does what Publikace or Žádosti does, the
control is theirs ([../../publikace/docs/security.md](../../publikace/docs/security.md),
[../../zadosti/docs/security.md](../../zadosti/docs/security.md)) and is only named here.

## What is worth protecting

| Asset                                                                                    | Why it matters                                                                                          | Where it lives                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| The tasks of a board                                                                     | the association's internal matters: money, partners, people, plans; a board's group only should read them | `tasks`, `task_links`, `task_events`                                  |
| The record of who did what                                                               | a solver, a cancellation, a deletion: the history the members trust                                      | `solvers`, `task_events`                                              |
| Sessions, administrators, the boards' groups                                             | decide who reads and changes every board                                                                 | `sessions`, `administrators`, `boards`                                |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET`, `SOURCE_SECRET_PORTAL` | forge a session, ask about group membership, ask what waits for any address                       | `.env` locally, `fly secrets` as `UKOLY_<name>` in production         |

What the app does **not** hold is part of the design: no Google token, no password, no right in
Workspace, no address outside the domain, no mail it could send.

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
  MEM -- "session cookie, CSRF" --> HOST
  PORTAL -- "HMAC envelope" --> HOST
  HOST -- "ukoly.vednemesicnik.cz" --> APP
  APP --> DB
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
```

## Threats and controls

### Signing in

As Publikace and Žádosti: Google's code flow with `state` and PKCE (S256), userinfo over the back
channel, `email_verified` and `hd` equal to `AUTHORIZED_DOMAIN`. A session lasts 7 days from
sign-in, fixed; the cookie is `HttpOnly`, `SameSite=Lax`, `Secure`; the id is rotated at sign-in
and sign-out, and sign-out is a `POST`. The domain is enough to sign in and gives nothing: what a
person sees comes from their groups.

### Who sees which board

- **Membership is the group's, asked again every 10 minutes**, fail-closed: an unreachable script
  denies the boards, never grants them, and the page says the check failed rather than that the
  person has none. The script takes the address, one group and its secret in the body over
  HTTPS, the contract Publikace uses; its `allowedGroups` bounds what a leaked secret could ask.
  A person removed from a group loses the board within
  10 minutes, a suspended or deleted account at the end of its session at the latest, since it
  cannot sign in again.
- **Every query is scoped by the board.** A task is found by board key and number, and the
  board's membership is checked before the task is read; there is no route by a task's database id.
  A task, its archive entry or its history on a board the person is not a member of answers 404,
  the same as a task that does not exist, so its existence leaks nothing.
- **A closed board is read only** for its members; the server refuses every change on it, not
  only the screen.
- **Administrators read every board**, because they set the boards up and delete what must not
  be there; on a board whose group they are not in they change nothing else. Their list is read
  on every request, so a removed administrator loses the right at the next one.
- **The group addresses are not secret, the groups' members are.** The app never lists a group's
  members; it only asks whether one address is in it.

### Who may change what

- **Members order, edit, cancel, restore and reopen; only solvers start and finish** (product
  decision 4). The rule is checked on the server inside the transaction that makes the change.
- **A person takes on and lets go only themselves.** No form takes another address as a solver
  (product decision 2), so a name on a task is always that person's own act.
- **Deleting is an administrator's.** The task's rows go, and a deleted-task row keeps the board,
  the number, who deleted it, when and why — nothing of the content — so the record does not
  lose the deletion itself.
- **Taking a solver off is allowed only for one who left the group**, asked of the membership
  service at that moment; an unavailable answer refuses it.
- **Every change writes its event** in the same transaction, so the history cannot fall behind
  what it records.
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
  refused whole.
- **Personal data of outsiders** has no field, and the add form says not to write it into a task;
  a task that carries it anyway is the administrator's to delete.

### The source API

As Žádosti's status API: an HMAC-SHA256 envelope over the timestamp and the payload, compared in
constant time, older than 5 minutes refused, the secret checked before the body is parsed, a body
over 4 KiB refused. One secret per caller. It answers counts, a day and a link, never a title, and
the boards are those of the asked address's groups, so Portál learns nothing the person could not
see. The log names the caller, never the asked address in the clear.

### Startup and configuration

As Publikace: production is the default and never falls back, the fake app binds only to
`127.0.0.1`, `.env` is never opened by tools or agents, and the repository holds only fictional
data on the `.test` domains.

## Accepted risks

- **Every member may cancel or edit any task of their board.** A volunteer group without a
  coordinator; the history names who did it, keeps the title and description an edit replaced,
  and cancelling is undone by restoring.
- **A member sees a board for up to 10 minutes after leaving its group**, as in Publikace.
- **The web's process holds Úkoly's secrets**, as it holds Publikace's and Žádosti's (log 0084).
  Úkoly adds little to that reach: no Google token and no mail.
- **What members write is theirs to keep sensible.** The app caps sizes and escapes everything; it
  cannot stop a member writing a sensitive thing into a task their group then reads.

## Personal data

| Data                                       | Whose                                  | Why it is kept                         | Kept until                                          |
| ------------------------------------------ | -------------------------------------- | -------------------------------------- | --------------------------------------------------- |
| Address and Google name                    | members and editors-in-chief on the domain | who added, took on and changed a task | while a task, a solver, an event or a session names them |
| Solvers and history                        | the same                               | the record of who did what             | with the task: 3 years after done or cancelled      |
| Deleted-task rows                          | administrators                         | who deleted a task and why             | with the board: 3 years after it was closed         |
| What members write into a task             | the association; sometimes about people | the task                               | with the task                                       |
| Sessions                                   | anyone who signed in                   | sign-in                                | deleted after they expire                           |
| Logs                                       | operations                             | errors and deletions                   | 30 days, no session ids, addresses masked           |

The association is the controller; the people whose data it is are on its domain and work with
it. No separate privacy page: the add form says what not to write into a task.
