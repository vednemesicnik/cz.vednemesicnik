# Architecture

How Žádosti will be built and how it talks to Google, the mail service and the other apps. The rules
behind it are in [product.md](product.md) and [security.md](security.md).

**Status: built, released as Účty (`ucty-v1.0.0`, #1174) and renamed Žádosti in #1585**, with no release gate: what follows
describes production. It follows Publikace
([apps/publikace/docs/architecture.md](../../publikace/docs/architecture.md)) wherever Žádosti needs
the same thing, so what is said there about the host holds here unless this document says
otherwise.

## Context

```mermaid
flowchart LR
  subgraph People
    AP["Applicant or donor"]
    AD["Administrator, group members"]
  end
  subgraph Fly["Fly.io · cz-vednemesicnik"]
    HOST["Front server<br/>routes by Host"]
    APP["Žádosti<br/>Remix 3, Node 26, SQLite"]
    PUB["Publikace"]
    WEB["The magazine's web"]
  end
  SCH["Schůzky<br/>(designed, not built)"]
  POR["Portál"]
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in"]
    MS["SCRIPT__Mail__Send<br/>zadosti@"]
    CONSOLE["Admin console"]
  end
  AP -- "/form/account?from=…, /form/donation, /form/enrolment, code, /manual" --> HOST
  AD -- "session cookie" --> HOST
  HOST --> APP
  HOST --> PUB
  HOST --> WEB
  APP --> OAUTH
  APP -- "HMAC envelope" --> MS
  APP -- "HMAC envelope,<br/>/api/v1/zadosti/enrolment/…" --> PUB
  SCH -- "link ?from=schuzky" --> AP
  SCH -- "HMAC envelope,<br/>/api/v1/requests/status" --> HOST
  POR -- "HMAC envelope,<br/>/api/v1/portal/waiting" --> HOST
  AD -- "creates the user by hand" --> CONSOLE
```

The administrator's step in the Admin console is outside the app on purpose: the app holds no
administrator's right ([product.md](product.md#purpose)).

## The stack and where it runs

- **Remix 3** with server rendering and a few islands (the copy button, the wait of a submit that
  calls the mail service, the message of a send without an answer, a page change that waits or
  fails, a toast's close, the phone's menu), on **Node 26**: `Temporal`, `node:sqlite`, TypeScript stripping with no build step. The
  same tools as Publikace: oxlint, oxfmt, `remix test`, `remix doctor`.
- **SQLite** at `DATABASE_PATH`, migrations applied at startup from `db/migrations`, as in
  Publikace. One process on one machine is the whole deployment.
- **`createZadosti(environment, { reportError })`** in `app/zadosti.server.ts` is the whole app as
  `{ fetch, close }`;
  it owns no process and refuses a misconfiguration before anything is opened. `server.ts` is the
  host for working on the app alone.
- **Production**: `zadosti.vednemesicnik.cz`, one more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the other applications:
  - its variables are `ZADOSTI_<name>`, handed over without the prefix by the host's one rule for
    every app (`server/app-environment.ts`), with the host's own `NODE_ENV`; on Fly anything but
    `production` is refused;
  - only its start fails alone: a refused configuration leaves its host answering 503, which the
    deploy's smoke test of Žádosti's `/sign-in` catches;
  - its errors reach Sentry through the host's `reportError` (`server/report-app-error.ts`),
    tagged `app: zadosti`; `app/host-contract.test.ts` holds `createZadosti` to the shape the host
    loads;
  - its database is `/data/zadosti.sqlite`, beside the others, and the host's backup copies it too,
    without the donation requests, the enrolments and the applications for membership
    ([The donors' data](#the-donors-data), [An enrolment](#an-enrolment),
    [An application for membership](#an-application-for-membership)); the signed declarations are a
    folder beside it, `/data/zadosti-scans`;
  - its DNS record is not proxied by Cloudflare, like Publikace's, so that the other apps' servers
    and the Apps Script fetches reach it;
  - it gets a version of its own in `scripts/release-version.ts` (semver, `zadosti-v1.0.0`);
  - the image knows which version it runs: the deploy works out the tag Žádosti's merge gets, or its
    newest one when the release left Žádosti unchanged (`scripts/release-version.ts`,
    `MODE=version`), and bakes it in as `ZADOSTI_VERSION`, beside the short commit as `ZADOSTI_COMMIT`.
    The panel's foot shows the version, or the commit when no tag stands for it, and both tag
    every error sent to Sentry; from `ucty-v1.0.0` on (`zadosti-v1.0.0` after the rename), a release shows its tag. A deploy that cannot work out the version
    ships with the commit alone.
- **The UI is shared with Publikace** through a workspace package, see
  [The UI](#the-ui-shared-with-publikace).
- **So is the server code**: the asset server's factory, the database's opening and migrating,
  the environment rule, the release gate, the mechanism of the Google sign-in and the session
  (`sign-in/`, #1188), the signed envelope, the Mailer client (`mail/`, #1178) and the e-mail's
  document with the logo are
  `@vednemesicnik/server-kit` (`packages/server-kit`). CSRF is `remix/middleware/csrf` on
  every page but the public forms (`/form/…`) and the API (`/api/…`), and `remix/middleware/cop` on every path; who may sign in, how long a session lasts and
  what an e-mail says stay Žádosti's.

## Identities

| Identity                                             | Used for                                                    | Never used for                          |
| ---------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------- |
| The signed-in person (administrator or decider)      | proving who they are (OAuth code flow + PKCE, userinfo)     | any Google API call                     |
| The membership script (its secret in the body)       | whether an address is in a kind's group                     | anything else                           |
| The applicant's contact address, proven by a code    | where the e-mails go; the key of a waiting request          | signing in; anything after the decision |
| `zadosti@`, the sending mailbox (through its Mailer) | every e-mail                                                | — the app never holds its credentials   |
| `zadosti.app@`, the app's Google account (#1807)     | Drive and Sheets: filing an admission (#1808)               | signing in; e-mails; the directory      |
| Each caller of the status API (its own secret)       | asking whether an account request from an address waits     | anything else                           |
| Portál (its own secret)                              | asking what waits for an address: a count per decided queue | anything else                           |

**The mailbox and the app's account are two.** The mailbox `zadosti@` holds nothing but its own
`SCRIPT__Mail__Send`: each app sends from a mailbox of its own, so a mailbox's Apps Script quota
(1 500 recipients a day) and its sender name are that app's alone (decided 5 Dec 2026).
`zadosti.app@` sends nothing and exists for the membership register alone (#1594): it is a member of
that shared drive and of nothing else ([Connecting the app's account](#connecting-the-apps-account)).

## Data model

States are derived from timestamps, never stored as enums. The migrations are the schema's one
source: `app/data/schema.generated.ts` describes the tables and their rows to the code and is written
from them, and a test fails while it differs.

```mermaid
erDiagram
  REQUEST ||--o{ CODE : "proven by"
  REQUEST ||--o{ REQUEST_EVENT : "history"
  REQUEST ||--o| DONATION_DETAIL : "a donation's"
  REQUEST ||--o{ DONATION_ACCOUNT : "a donation's"
  REQUEST ||--o| ENROLMENT_DETAIL : "an enrolment's"
  REQUEST ||--o{ ENROLMENT_ROLE : "an accepted enrolment's"
  REQUEST ||--o| MEMBERSHIP_DETAIL : "an application's"
  REQUEST ||--o| MEMBERSHIP_SCAN : "a sent application's"
  REQUEST ||--o| MEMBERSHIP_ADMISSION : "an admission to finish"
  PERSON ||--o{ MEMBERSHIP_ADMISSION : "began"
  PERSON ||--o{ REQUEST_EVENT : "acted"
  PERSON ||--o{ REQUEST : "decided"
  PERSON ||--o{ SETTINGS_CHANGE : "changed"
  PERSON ||--o{ GROUP_CHANGE : "changed"
  PERSON ||--o{ SESSION : "signed in, by email"
  KIND_GROUP ||--o{ GROUP_CHANGE : "by kind"

  REQUEST {
    text id PK "a CUID"
    text first_name "null for a company, as last_name"
    text last_name
    text contact_email "lower case, unique among a kind's and scope's waiting requests"
    text kind "the kind of request, from the code: account, donation, enrolment or membership"
    text scope "empty but for a donation: its year and donor"
    text account_role "member or editor_in_chief; set exactly on an account request"
    text message "plain text, optional"
    text source "from=…, only listed values"
    text form_token_hash "SHA-256 of the cookie's token, while Neověřená; replaced when the same form is sent again"
    text form_key_hash "SHA-256 of the form's one-time key, while Neověřená"
    text proposed_address "computed when verified"
    instant created_at
    instant verified_at "null while Neověřená"
    instant done_at
    text created_address "unused since #1222; a later contract migration drops it"
    instant declined_at "and decline_reason"
    text decided_by FK
    instant decision_mailed_at "when the mail service took the decision's e-mail; null until then"
  }
  DONATION_DETAIL {
    text id PK "a CUID"
    text request_id FK "unique, deleted with the request"
    int year
    text donor_type "person, sole_trader or company"
    text company_name "a company's"
    text birth_date "a person's"
    text company_number "a sole trader's or a company's"
    text street "and postal_code, city"
  }
  DONATION_ACCOUNT {
    text id PK "a CUID"
    text request_id FK "deleted with the request"
    text account "a Czech number with its bank's code, or an IBAN, without spaces"
  }
  ENROLMENT_DETAIL {
    text id PK "a CUID"
    text request_id FK "unique, deleted with the request"
    text phone "as typed"
    instant attempted_at "the last acceptance that may have been written to the roster"
    text outcome "new, returned or member: what the acceptance did there"
    text roster_name "the person's name there, set with the outcome"
  }
  ENROLMENT_ROLE {
    text id PK "a CUID"
    text request_id FK "deleted with the request"
    text name "a role chosen at the acceptance, as the roster called it then"
  }
  MEMBERSHIP_DETAIL {
    text id PK "a CUID"
    text request_id FK "unique, deleted with the request"
    text birth_date
    text address
    text phone "as typed, optional"
    text application_code "unique, VDM-XXXX-XX"
    instant address_verified_at "the right code; until the declaration comes, a draft"
  }
  MEMBERSHIP_SCAN {
    text id PK "a CUID, the file's name in the folder"
    text request_id FK "unique, deleted with the request"
    text type "application/pdf, image/jpeg or image/png"
    int size
  }
  MEMBERSHIP_ADMISSION {
    text id PK "a CUID"
    text request_id FK "unique, deleted with the request"
    text person_id FK "who began it"
    text decided_on "the assembly's day, the first one entered"
    instant started_at
    text drive_file_id "given out by Drive before the upload"
    int row_mark "the app's number for the row, as its developer metadata"
    instant file_stored_at "null until Drive confirmed the declaration"
    instant row_written_at "null until Sheets confirmed the row; then only the e-mail is left"
    instant attempted_at "the last attempt"
    bool is_unanswered "whether Google left the last attempt without an answer"
  }
  CODE {
    text id PK "a CUID"
    text request_id FK
    text code_hash "SHA-256, never the code"
    instant sent_at "when the mail service took it"
    instant send_failed_at "when it refused or did not answer; neither while on its way"
    instant expires_at "15 minutes"
    int attempts "at most 5"
    instant used_at
  }
  REQUEST_OUTCOME {
    text token_hash PK "SHA-256 of the cookie's token"
    text contact_email
    text outcome "sent or waiting"
    instant since "verified_at, or the waiting request's"
    text source
    int donation_year "a donation's"
    text application_code "an application's"
    instant created_at "kept one hour"
  }
  REQUEST_EVENT {
    text id PK "a CUID"
    text request_id FK
    text kind "corrected, done, declined, mail_failed, refused, unconfirmed"
    text mail "notice, done, declined, ended or received: only on mail_failed"
    text person_id FK "empty on mail_failed"
    text previous_name "on an enrolment's corrected only"
    instant at
  }
  PERSON {
    text id PK "a CUID"
    text email "unique: whoever signed in"
    text display_name "from Google at the last sign-in"
    instant first_seen_at
  }
  KIND_GROUP {
    text id PK "a CUID"
    text kind "unique"
    text group_email "on AUTHORIZED_DOMAIN"
  }
  APP_ACCOUNT {
    int id PK "always 1"
    text email
    text refresh_token "AES-256-GCM"
    instant connected_at
    text connected_by "an administrator's address"
    instant disconnected_at "Google stopped accepting the token"
  }
  SETTINGS_CHANGE {
    text id PK "a CUID"
    text field "a kind's group, or the app's account"
    text old_value "null when set"
    text new_value "null when taken away"
    text person_id FK
    instant at
  }
  GROUP_CHANGE {
    text id PK "a CUID"
    text kind
    text old_group "null when set"
    text new_group "null when taken away"
    text person_id FK
    instant at
  }
  SESSION {
    text id PK
    text email "the person's; empty before the sign-in"
    text data
    instant created_at
    instant expires_at "7 days from the insert"
    instant last_seen_at
  }
```

Beside them stand the counters of the limits (codes per address, forms per IP, the daily mail
cap): `limit_events`, one row per counted event with its kind, its key (the address, the IP, or
empty for the cap) and its time, kept 24 hours. Counting and adding is one step for the whole
process, and so is every transaction: the app's one SQLite connection runs one at a time.

**The kinds of request are the code's** (`app/domain/request-kinds.ts`): an ID, the queue's
words, whether the administrator always decides it, the card Portál gets, and the path of its public
form with the sentence that shares it. A queue's header joins that path to `APP_ORIGIN`. The column holds
the ID with no `CHECK`, so a kind is added without rebuilding the table. Three are always there,
`account`, `donation` and `membership`; the suite adds another through `createZadosti`'s host
options, which production refuses. `enrolment` is there only when the deployment names a roster to write
an accepted one to (`rosterSource`, § Configuration): `requestKinds` leaves it out otherwise, and its
queue, its row in Settings and its form with it. A kind's code is its own: its
form in `app/actions/form/<kind>/` over the flow they all share (`app/actions/form/code-flow.server.tsx`: the honeypot, the limits, the code, the
outcome), and its screens and actions in `app/actions/admin/`. The queue and a request's page have
one address for every kind and hand a donation to `app/actions/admin/donations/`, an enrolment to
`app/actions/admin/enrolments/`, an application for membership to `app/actions/admin/memberships/`.

**A request's address carries the place it was opened from**: the filter and the page of its queue
(`?page=2&state=waiting`, `app/actions/admin/requests/queue-view.ts`). Its dialogs, its forms and the
redirects after them keep both, so the way back survives a refused form and works without a script.
It leads to the queue with the request's ID (`from`), and the queue opens the page where that request
stands now and gives it the focus. For a request that left the list, the queue goes by how long it had
waited; a deleted one is not there to ask, so the action that deletes it names its successor. All
three only build a way back inside the app: a value that is no filter, page or request of the queue is
ignored. An address without them, from an e-mail or from Portál, leads to the first page of the filter the
request is in. The queues are read whole and the code picks the page
(`packages/server-kit/list-pages.ts`), as Publikace's roster does.

**Each kind's group is a row of `kind_groups`**, set in Settings by the administrator, and every
change is a row of `settings_changes` (`packages/server-kit/settings-changes/`), kept for good: who could
see a queue when is its record. A connection of the app's account is a row there too. The administrator reads it at `/settings/changes`. `group_changes` is
what the app wrote before that table and is no longer read (#2029).

**`people` is everybody who signed in**, by address, with the name Google last gave. A decision,
an event, an admission not yet finished, a change of Settings and a session name a person; the nightly retention deletes a person
nothing names any more. A page calls a person by that name, with the address beside it where two
people share the name (`packages/server-kit/person-names.server.ts`). `administrators` stays only as the history of `ADMIN_EMAIL` below; who
may sign in is never read from it.

**Who sees what is decided in one place**, `app/auth/access.server.ts`: for an address, whether it
is the administrator and, per kind, `decides`, `not` or `unknown`. The administrator decides a kind
the administrator always decides without asking; otherwise the kind's group is asked of the
membership script through the kit's group answers (a yes or a no kept 10 minutes and asked again in
the background from 5 on, so only a page after a longer pause waits; a failure kept 1 minute); no group, `not-member` and `unknown-group` are `not`, `unavailable` is `unknown`. The
session's check, every page and action of the administration, Settings and both APIs read it.

**`ADMIN_EMAIL` decides who is listed, at every start.** `createZadosti` makes the list match the
variable before the first request, in one transaction: with nobody listed it adds the address;
with another address listed it marks that row removed, deletes its sessions and adds the new
one; with the same address it changes nothing. Changing the secret restarts the machine, so the
replaced account is signed out at once. Nothing else adds or removes an administrator, and
nothing is stored in place of the notice address: it is `ADMIN_EMAIL` too (product decisions 1
and 6).

**The sessions are the kit's.** Every Remix app of the repository keeps its sessions as rows of a
`sessions` table of the same shape, written by the storage in `packages/server-kit/sign-in/`
(log 0104), so a session names its person by address, not by key. Replacing the administrator
deletes their sessions by that address in the same transaction. Every request reads the person's
access again: a person who decides no kind any more is signed out, and one whose groups could not
all be asked stays signed in and sees the strip of `20y`.

**`request_outcomes` is what `/form/account/sent` would say, kept an hour for a browser whose answer was
lost.** The right code writes it in the transaction that verifies the request or, when one from
the address already waits, deletes it; its key is the hash of the token the browser still holds.
It carries no link to the request, since the request it answers may be gone.

**One waiting request per kind, address and scope** is a partial unique index on
`(kind, contact_email, scope)` where `verified_at` is set and neither `done_at` nor `declined_at`
is.

### The donors' data

A donation request is deleted when it is decided, and three things make the deletion whole:

- **one transaction** deletes the request, whose codes, history, details and accounts cascade, the
  outcome kept for the donor's browser and the count of codes sent to the address
  (`app/data/donations.server.ts`);
- **the file keeps no trace**: the database is opened with `isErasingDeleted` (SQLite's
  `secure_delete`), so a deleted row is overwritten, and the file is written anew after it (`eraseDeletedRows`),
  since SQLite leaves copies of rows it moved between pages,
  and by the hourly sweep, which also finishes for a deletion that found the file in use;
- **the uploaded backups never had it**: `scripts/backup-database.sh` deletes the donation requests,
  the outcomes and the limits' counters from the temporary copy and vacuums it before it is packed
  ([docs/\_manual-database-backup.md](../../../docs/_manual-database-backup.md)). A restore from the
  bucket comes back without the waiting ones, and those donors have to ask again.

What is left are the volume's daily snapshots on Fly, kept 5 days.

**`request_events` is a request's history beside `verified_at`**: a corrected name, a decision
and an e-mail the mail service did not take, newest first on the request's page. A correction and
a decision name the person who made it; a failed e-mail names which one it was and nobody. A
correction is written in the same transaction as the new name and the new proposed address, and
only while the request waits.

## Flows

### A request

```mermaid
sequenceDiagram
  actor P as Applicant
  participant A as Žádosti
  participant M as Mail service
  actor S as Administrator
  P->>A: GET /form/account?from=schuzky
  A-->>P: the form (10a)
  P->>A: POST name, contact e-mail, kind, message, the form's one-time key, the honeypot
  alt the hidden field filled, no valid stamp, or under 1 s since the form was drawn
    A-->>P: enter the code (nothing stored, counted or sent)
  end
  alt the key's first send made a request still Neověřená
    A->>A: the request takes the new cookie's token
    A-->>P: enter the code (no second code, no place under the limits)
  end
  A->>A: limits per IP and per address, the daily mail cap
  alt a request from that address is waiting
    A-->>P: the code step anyway (no answer reveals it yet)
  end
  A->>A: insert Neověřená, a code (hash, 15 min)
  A->>M: the code, nothing the form carried
  A-->>P: enter the code
  P->>A: POST code
  alt wrong or expired
    A-->>P: try again, 5 attempts
  else right, and a request is already waiting
    A->>A: delete this one
    A-->>P: your request from 23 Nov is waiting
  else right
    A->>A: verified_at, proposed address
    A-->>P: request sent
    A->>M: notice to the administrator
  end
```

The page answers the same way whether a request is waiting or not until the code is entered, so
the form tells nobody whether an address has asked before.

**An answer that never reached the browser is survived on the server.** A form sent again with
the same key leads to the code step of the request its first send made. A browser whose right
code went through is led by `GET /form/account/code`, `POST /form/account/code` or
`POST /form/account/code/resend` to that request's
outcome (`10c` or `10d`) for an hour: by the cookie when the redirect arrived and the page after
it did not, by the outcome kept on the server when nothing arrived and the cookie still holds the
token. The administrator's notice still goes once. In the browser, the three buttons wait on the shared
`PendingSubmit` (one wait over the code step's card, _Opravit údaje_ locked with it), and a send
that got no answer says so where the server's messages stand (`10g`).

### A decision

```mermaid
sequenceDiagram
  actor S as Administrator or account group member
  participant A as Žádosti
  participant W as Membership script
  participant G as Admin console
  participant M as Mail service
  S->>A: the queue, then the request
  A->>W: is S in the kind's group? (not asked for the administrator of accounts; kept 10 min)
  alt no, or a kind S does not decide
    A-->>S: 404, nothing written
  else the script did not answer
    A-->>S: Žádost teď nejde ukázat, nothing of the request
  end
  A-->>S: who, role, message, proposed address
  S->>G: create the user by hand (link to the console)
  S->>A: Označit jako založené
  A->>A: done_at, event
  A->>M: Účet je založený to the contact address
  Note over S,A: or Zamítnout with a reason, declined_at, the e-mail with the reason
```

Every action on a request (_Opravit jméno_, the decision, _Poslat znovu_) asks the same before it
writes, and the event and `decided_by` name the person who acted.

The e-mail goes after the commit. A mail failure keeps the decision, writes `mail_failed` into the
history and offers _Poslat znovu_ on the request; the e-mail carries an idempotency key, so a
retry is one message. The key names the request by its `rowid`, which the migration to CUIDs set
to each row's old number, so a decision e-mail that went before it, its answer lost, is not sent
twice after it. The keys took the prefix `zadosti-` with the rename (#1585), so that guarantee does not reach across its deploy. A sent decision e-mail stamps `decision_mailed_at`; the request's page offers
_Poslat znovu_ while a decided request has none, and every failed attempt is one more `mail_failed`
row. A decision is never changed: one posted for a request another window decided first writes
nothing. The notice of a new request fails the same way, without _Poslat znovu_: it goes once.

### A donation request

The form is the account's flow with a form, a cookie (`zadosti_donation`, `Path=/form/donation`) and
a stamp purpose of its own, and every path under `/form/donation` answers 404 while the kind has no
group. _Přidat účet_ and _Odebrat_ send the form with an `intent` when no script runs: that answer
draws the form again with its first stamp, stores nothing and takes no place under the limits.

```mermaid
sequenceDiagram
  actor D as Donor
  participant A as Žádosti
  participant M as Mail service
  actor S as Donations group member
  D->>A: POST /form/donation, then the code
  A->>M: notice to the group's address: the year and a link
  S->>A: the queue, then the request
  Note over S: finds the payment in the bank,<br/>sends the confirmation from dary@
  alt Označit jako odeslané (POST /requests/:id/sent)
    A->>A: delete the request and its data
  else Ukončit bez potvrzení (POST /requests/:id/end)
    A->>M: the reason, key zadosti-donation-ended:<id>
    alt taken
      A->>A: delete the request and its data
    else not taken
      A->>A: mail_failed, the request waits on
      A-->>S: the dialog with the reason
    end
  end
```

The e-mail that ends a request goes before the deletion, the one place where mail comes first: what
it needs is what gets deleted. Decisions on one request run one after another
(`donations/decision-queue.ts`), so a colleague who decides while the e-mail is on its way waits for
it, and then finds the request gone or, when the e-mail failed, still waiting. The e-mail's key is the
request's, so a lost answer makes no second e-mail. One limit comes with it: when the mail service
took the e-mail but its answer was lost, a reason rewritten for the next attempt is not mailed, and
the donor keeps the first one.

An action of the account answers 404 on a donation request. An action of the donation leads whoever
decides donations to the queue with _Žádost už je vyřízená_, whether the request is gone or is of
another kind: the two must look alike, so nobody learns of a request they do not decide. Everybody
else gets 404.

### An enrolment

The form is the account's flow with a form, a cookie (`zadosti_enrolment`, `Path=/form/enrolment`), a
stamp purpose and a limit of forms from one IP address of its own (20 an hour over the one shared
count). Every path under `/form/enrolment` answers 404 while the kind is not configured or has no
group. The right code sends the group a notice with a link and nothing of the person, and the
enrolment waits in the group's queue. An account's decisions answer 404 on it, and its own two are
`/requests/:id/accept` and `/requests/:id/refuse`, whose `GET` is the dialog over the request's page.

```mermaid
sequenceDiagram
  actor E as Editor-in-chief
  participant A as Žádosti
  participant P as Publikace
  participant M as Mail service
  E->>A: Přijmout do redakce
  A->>P: lookup: request id, name, address
  P-->>A: the roles, who matches, an acceptance it already wrote
  E->>A: whom, which roles
  A->>P: lookup again: do the same people match?
  A->>A: attempted_at
  A->>P: accept: the choice, everybody the dialog showed
  alt written now, or by an earlier call with the same request id
    A->>A: done_at, outcome, roster_name, roles, event
    A->>M: přijali jsme vás
  else the roster changed, or refused
    A->>A: attempted_at as it was before
    A-->>E: the dialog, with what it says now
  else no answer, a 5xx or one that cannot be read
    A->>A: event unconfirmed, the enrolment waits on
    A-->>E: Přijetí není potvrzené, Dokončit přijetí
  end
```

- **The client tells four things apart** (`app/roster/roster.server.ts`): accepted, changed, refused and
  _unanswered_, which is everything that does not say whether the write happened. A 4xx says only that
  this call wrote nothing, so it never clears a mark an earlier call left.
- **`attempted_at` is written before the call**, so an app that dies while it waits leaves the mark. It
  holds the last acceptance that may have been written; a call answered as not written puts back what
  was there before it.
- **_Dokončit přijetí_ asks first.** When Publikace wrote the acceptance, the dialog shows what holds and
  the decision is recorded from it, with no second write. When it did not, the choice is made again.
  A person erased from the roster since cannot be accepted by the same enrolment, only refused.
- **_Nepřijmout_ asks only while the mark is there.** The refusal goes through once the lookup says that
  nothing was written and the acceptance can no longer land: Publikace takes a signed call for 5
  minutes, and one more is for the clocks. Until then the dialog says from what time to try.
- **The mark goes once nothing can come of it** (`enrolments/settle-attempt.ts`): the same answer after
  those 6 minutes, to either dialog, clears `attempted_at` if it still holds that attempt. The enrolment
  is an ordinary waiting one again, and its name can be corrected.
- **Decisions on one enrolment run one after another** (`requests/decision-queue.ts`), the calls to
  Publikace included, so two editors make one acceptance.

The uploaded backups leave enrolments out as they do donation requests, by the same script.

### An application for membership

The shared flow lets a kind go on after the right code instead of sending (`prover` in
`code-flow.server.tsx`). `address_verified_at` marks the draft, and the request's own `verified_at` is
written only with the stored declaration, so queues, counts, Portál, the status API and the index of
waiting requests need to know nothing about drafts.

```mermaid
sequenceDiagram
  actor K as Applicant
  participant A as Žádosti
  participant F as Declarations' folder
  participant M as Mail service
  K->>A: POST /form/membership, then the code
  A->>A: address_verified_at, the cookie for 30 days
  K->>A: GET /form/membership/declaration, printed and signed
  K->>A: POST /form/membership/signature, the file
  A->>A: the draft and the limit, then the body, its size and type
  A->>F: the file under a new id
  A->>A: one transaction: verified_at, the scan's row, the outcome
  alt committed
    A->>M: received, and the notice to the group
    A-->>K: /form/membership/sent with the application's code
  else already waiting, corrected meanwhile, or failed
    A->>F: remove the file
  end
```

- **The upload reads its own body** (`uploaded-declaration.server.ts`), so its path is left out of the
  form parser, as the API's are (`outsideOwnBodies` in `app/middleware/outside-api.server.ts`).
- **The files are not in the database** (`app/data/scan-files.server.ts`). The hourly
  `eraseDeletedRows` writes the whole file anew, and with 8 MB declarations in it that would hold
  up every app of the process. The folder is `<database>-scans` beside it; a database in memory gets a
  temporary one.
- **The sheet is printed from a hidden frame** (`public/print-declaration.tsx`), so the page around it is
  never on paper; without a script the same control is a link to the sheet.
- **The scan has an address of its own**, `/requests/:id/scan` (`app/actions/admin/memberships/`), which
  asks the access rule as the application's page does and answers the file's bytes with the type the
  upload was found to be. The page's photo is the same address. A file that has a row and cannot be read
  is a 500 with a page that says so, and is reported.
- **Closing deletes the rows, then the file** (`close-application.ts`). A file that cannot be removed is
  reported and left to the hourly sweep of the files no row names, which also takes the files of the
  applications the nightly retention deletes.

The uploaded backups leave the applications out by the same script, and never held the folder.

### Recording an admission

`app/membership/record-admission.server.ts` records an admission and finishes one that was cut short;
both are `POST /requests/:id/admit`, with the day and without it. Google goes first, then the e-mail,
then the deletion (product decision 19, log 0209).

```mermaid
sequenceDiagram
  actor V as Leadership
  participant A as Žádosti
  participant D as Drive
  participant S as Members' sheet
  participant M as Mail service
  V->>A: POST /requests/:id/admit, the day of the decision
  A->>S: the names of the columns
  A->>D: the year's folder, made when there is none, and an ID for a new file
  Note over A: refused or no answer: nothing was written, the dialog stays
  A->>A: membership_admissions: the day, the file's ID, the row's mark
  A->>D: the declaration under that ID
  A->>A: file_stored_at
  A->>S: the whole tab, for the last row that is not empty
  A->>S: one batch: a new row, its cells, its mark
  A->>A: row_written_at
  A->>M: the admission, one idempotency key for the application
  A->>A: the application deleted, then the declaration's file
  A-->>V: the queue
```

- **Every write can be repeated.** Drive takes a file under an ID it gave out once only and answers 409 to
  the second; the app then looks whether the file is there, and takes no 409 for a stored one. The row, its cells and its mark (developer metadata with a number
  of the app's) are one `spreadsheets.batchUpdate`, whole or not at all; a repeat looks for the mark
  first.
- **Finishing looks first, for the row and then for the file.** A declaration somebody binned before its row
  was written is stored again under a new ID. Where the row is
  there already, only its link is written anew, in the row found by its mark.
- **The e-mail's key holds for three days**, as long as the Mailer remembers it. An e-mail that went out
  while its answer was lost goes a second time when somebody presses _Poslat znovu_ later than that.
- **An attempt is noted before the first write**, so even a process that ended in the middle leaves an
  application that says its admission has to be finished. It is taken back when Google surely wrote
  nothing.
- **People write into the sheet too**, and a row of theirs may lack any cell. So the app asks for the
  whole tab and takes the last row with anything in it, whichever column that is. Of the rest it uses only
  the names of the columns: when somebody moved one while the declaration was on its way, the row is not
  written and the admission waits to be finished. Its own row is inserted as a new one below, so it never lands on what somebody types
  meanwhile, and the only row it changes later is its own, found by its mark.
- **The columns are found by name**, in any order. One the app does not fill, as `Členství ukončeno`,
  stays empty; one that it needs and does not find refuses the recording before anything is filed. The phone goes in as it is dialled,
  `+420604123456`, without the spaces it was typed with.
- **One application is decided once at a time**: recording, finishing, closing and _Poslat znovu_ share a
  queue (`createDecisionQueue`), and one recording asks Google for 30 s at
  most before the row and 15 s for the row's write alone, so that no row is sent with a second left.
- **`app/google/`** holds the calls: `register-files.server.ts`, `register-sheet.server.ts`
  and `register-row.ts` (the columns). The HTTP layer, what an answer means and how a cell is written are the
  server kit's `google/`.

## The status API

What Schůzky asked for (`15e` in its canvas), open to any app of the estate that gets a secret.
It answers about **account requests only**: a request of another kind from the same address is
never `pending` here, and the contract did not change with the kinds.

```
POST /api/v1/requests/status
{ "timestamp": 1796073600, "payload": "{\"email\":\"petr.maly@external.test\"}", "signature": "…" }
```

- **The envelope is the estate's**, the same shape `Toolkit.readSignedRequest` reads and the
  Mailer takes: `timestamp` is Unix seconds, as `signEnvelope` in the server kit writes it, and
  `signature` is HMAC-SHA256 of `${timestamp}.${payload}` in hex. A request more than 5 minutes
  off, either way, is refused. Žádosti reads it with `readSignedAddress` from the server kit's
  `signed-address.server.ts`, which caps the body, verifies the envelope with `verifyEnvelope`
  (`signed-envelope.server.ts`, beside the signer) and reads the signed address.
- **One secret per caller** (`STATUS_SECRET_SCHUZKY`, …), so that a leaked one is replaced
  without touching the others and a log line names the caller. The request names no caller:
  Žádosti tries every configured secret, and the one that matches names it. With none configured,
  every call is refused.
- **The answer says only what the caller needs**:

```jsonc
{ "ok": true, "pending": true, "since": "2026-11-23" }
{ "ok": true, "pending": false }        // none waiting: never, unverified, done or declined
{ "ok": false, "error": "invalid_signature" }
```

_Done_ and _declined_ are both `pending: false`: the caller learns that it should stop showing
the status, not how the request ended. `since` is the day the request started waiting, its code
entered, as a Europe/Prague date; Schůzky shows it (its `13d`).

| Status | `error`             | When                                                                                         |
| ------ | ------------------- | -------------------------------------------------------------------------------------------- |
| 413    | `too_large`         | the body is over 4 KiB, refused before it is read                                            |
| 401    | `invalid_signature` | the envelope cannot be read, it is more than 5 minutes off, or no configured secret signs it |
| 400    | `invalid_payload`   | after the signature passed, the payload is not `{ "email": "…" }` with one address           |

Every answer, a refusal included, carries `Cache-Control: no-store`.

- **The API is a contract.** It is versioned, a field is never renamed in place, and a change to
  what it takes or returns is a change in the caller too.

Schůzky and Žádosti will run in one process, but the call stays HTTP through the host: the apps stay
apart and either can move out.

## Portál's question

Portál asks every source what waits for the person signed in to it
([apps/portal/docs/architecture.md § Sources](../../portal/docs/architecture.md#sources)), and Žádosti
is one: `POST /api/v1/portal/waiting`, in the same envelope as the status API, signed with
`SOURCE_SECRET_PORTAL`. The contract is Portál's, so it is versioned there, and the call, its
refusals and its log are the server kit's `answerPortalWaiting` (`portal-waiting.server.ts`),
which Publikace answers with too. What Žádosti decides is whom it tells:

- **a person who decides a kind** gets one card per kind they decide, in the code's order, read
  from the access rule (§ Data model): the administrator always gets the account card without
  Google being asked, a group member gets the card of each kind whose group answers yes. The
  account kind's card is `kind: "requests"`, the donations' `kind: "donations"`, the
  enrolments' `kind: "enrolments"` and the applications' for membership `kind: "memberships"`:

  ```json
  {
    "cards": [
      {
        "kind": "requests",
        "count": 2,
        "oldestAt": "2026-12-15T09:14:00Z",
        "href": "https://zadosti.vednemesicnik.cz/requests?kind=account"
      }
    ]
  }
  ```

  `count` is the requests _Čeká_, `oldestAt` when the one waiting longest had its code entered,
  left out with none waiting, and `href` that kind's queue. With none waiting the count is 0 and
  the card stays, so Portál says _Nic nečeká_ and keeps the link;

- **a kind whose group the membership script could not answer for** gets no card, since an
  uncertain answer shows nothing; Portál shows what the other sources sent;
- **anybody else**, a replaced administrator included, gets `{ "cards": [] }`.

The answer carries a count, a time and a link, never an applicant's name, address, kind or
message. Without the secret the path answers 404; the refusals are the status API's (413, 401,
400), every answer is `no-store` and sets no cookie, and the log line names the caller and the
outcome per kind (`[portal] portal: account 2 waiting`), never the address.

## The UI shared with Publikace

Žádosti draws the same design system as Publikace, with the same kind of components: Remix 3
components that write the design system's `vdm-*` markup over its stylesheet. They come from the
workspace package **`packages/ui`** (`@vednemesicnik/ui`, private), which Publikace draws from
too and Schůzky will ([#1168](https://github.com/vednemesicnik/cz.vednemesicnik/issues/1168)):

| In the package                                                                                                                      | In the app                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| the design system's copy (`ds/`), with its README and pinned version                                                                | the components that know the app's domain or routes        |
| the generic components (`Callout`, `SoloCard`, `Dialog`, `Toast`…)                                                                  | the components that know the app's sections and routes     |
| the page shell: `Document`, `AppShell`, the panel's parts, the page column, and the page without the panel: `CardPage`, `BrandHead` | `Layout` and `Panel`, which put the app's sections in them |
| `typography.ts` (`` tied`…` ``), which the islands import                                                                           | the browser floor (`.browserslistrc`) and the asset server |
| the wait of a submit and the message of a send without an answer                                                                    | the message's words, by the form it names                  |

- **One copy of the design system for the Remix apps.** A refresh is one PR that changes every
  app at once, which is what the design system already means: a token changed there changes all
  of them. The web keeps its own React components; it is not part of this.
- **Served by each app's own asset server**, built by the server kit's `createAppAssets`
  (`packages/server-kit`) with a mount of the package (`ui`, found from the kit's own folder);
  `allowPackages` alone refuses its files as outside every mount.
  Only its `ds/` and its `public/` are allowed, never the whole package. Its stylesheet, fonts
  and islands get each app's own fingerprinted `/assets/ui/…` URLs, compiled for that app's
  floor.
- **Source, not a build.** The package ships `.tsx`, as the apps do, and `remix/node-tsx` loads it
  through its real path (`packages/ui/…`), so Node's refusal to strip types under `node_modules`
  does not apply. Its own `tsconfig.json` gives it `jsxImportSource: "remix/component"`.
- **One `remix`.** The package takes `remix` as a peer dependency and a dependency at the apps'
  version; Žádosti declares the same version, which a root test holds.
- **The package has its own checks** (oxlint, oxfmt, `tsc`, `remix test`, CI `ui-*`), and every
  app that depends on it runs its own on a change there. A change in the package counts as a
  change of Žádosti for its version once Žádosti depends on it.
- **The page shell is shared.** The HTML `Document`, given the app's name and assets, `AppShell`
  (the panel beside the page, the phone's top bar and its menu), the panel's parts (`Panel`,
  `PanelBrand`, `PanelNav`, `PanelItem`, `PanelSeparator`, `PanelFoot`, `PanelUser`,
  `PanelSignOut`, `PanelVersion`), the page column, and the frames of a page without the panel
  (`CardPage`, `BrandHead`) are in the package; each app's `Layout` and `Panel` name its sections
  and what stands over and under its page.
- **A send without an answer is detected once.** `public/page-change-failures.ts` tells a send
  whose answer never came from one that came, `public/no-answer-callout/` and
  `public/no-answer-message/` draw its message; Publikace's link pages and Žádosti's applicant's
  pages use the same.
- **A page change that waits or fails is said on every page**, by the package's islands (log
  0178): a page of the administration waits on the membership service once a kept answer is 10
  minutes old. After 300 ms a line runs along the window's top, and one that gets no answer is a
  toast, or a Callout in the dialog that stands over the page. The writes that wait on mail carry
  their own mark, `PendingSubmit` (#1214, #1238), and get no line: one wait, one mark (otvhtt91).
  The applicant's pages say a send without an answer in their own words, so the code step's toast
  says only that _Opravit údaje_ did not open.

### Connecting the app's account

An admission is filed as `zadosti.app@`, which the administrator connects once in Settings › _Účty
aplikace Žádosti_ (`20z`). The mailbox `zadosti@` stands beside it there, as in Publikace and
Schůzky, with no state and no button.
The mechanism is the server kit's (`app-account/`), shared with Schůzky, and so are the words around
connecting (`connection-words.ts`); the scope, the permission's name and what the card and the banner
say are in `app/domain/app-account.ts`.

- **`POST /settings/account/connect` → Google's consent → `GET /settings/account/callback` →
  `/settings#accounts`**, for the administrator only, both ways; anybody else gets a 404. How it
  went travels in the session, never in the address. A sign-in that ran out meanwhile comes back to
  Settings, since Google's code works once.
- **One account and the scope, or nothing.** Only `APP_ACCOUNT_EMAIL` with `auth/drive` is stored;
  any other return writes nothing and leaves a connected account as it was. A missing permission and
  a cancelled consent get the same sentence.
- **The state is the row**: none is _Nepřipojeno_, `disconnected_at` is _Odpojeno_. Google answering
  `invalid_grant` to the stored token sets it, and so does a token that no longer decrypts. Any
  other failure of Google changes nothing.
- **The banner** over every screen of the administrator reads the state on each request
  (`loadAccountStatus`), and only once the applications have a group: before that no application can
  come. The card is in Settings sooner, so the account can be connected ahead.

## Background work

All in the app's process:

| Work                | When        | Does                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unverified requests | every hour  | deletes requests not verified within 24 hours, but for a draft of an application whose address was proved, which has 30 days from then, and their codes, the limits' counters older than 24 hours, and the outcomes kept for a lost answer older than an hour; then erases the deleted rows from the file                               |
| Signed declarations | every hour  | deletes the files no row names, an hour old or more                                                                                                                                                                                                                                                                                     |
| Retention           | every night | deletes decided account requests and enrolments 6 months after the decision (product decisions 7, 17), and applications for membership once their last day for recording an admission has passed on the association's clock (decision 18), but for one whose admission waits to be finished; a decided donation request is gone already |
| Expired sessions    | every night | deletes them                                                                                                                                                                                                                                                                                                                            |

No Apps Script job talks to Žádosti.

## Configuration

Each is `ZADOSTI_<name>` in production; `createZadosti` refuses to start without the required ones.

| Group      | Variables                                                                                                                                                                                                                                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in    | `APP_ORIGIN`, `AUTHORIZED_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `ADMIN_EMAIL`                                                                                                                                                                                                                           |
| Mail       | `GAS_MAIL_SEND_URL`, `GAS_MAIL_SEND_SECRET` (the mail service of `zadosti@`), `PUBLIC_MAIL_PER_DAY` (100 unless set); the notice address is `ADMIN_EMAIL`                                                                                                                                                                                |
| Membership | `GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET` (`SCRIPT__Auth__Group_Membership`), optional, both or neither; without them no group can be set, so the donation's, the enrolment's and the membership's forms stay closed and the account requests are the administrator's alone                                              |
| Status API | `STATUS_SECRET_<CALLER>`, one per caller, optional; `<CALLER>` names the app in the log (`STATUS_SECRET_SCHUZKY` → `schuzky`), and a value shorter than 32 characters refuses the deployment                                                                                                                                             |
| Portál     | `SOURCE_SECRET_PORTAL`, optional; without it `/api/v1/portal/waiting` answers 404, and a value shorter than 32 characters refuses the deployment                                                                                                                                                                                         |
| Roster     | `ROSTER_SOURCE_URL`, `ROSTER_SOURCE_SECRET`, optional, both or neither: Publikace's address and the secret it holds as `SOURCE_SECRET_ZADOSTI`; without them the app takes no enrolments; a secret shorter than 32 characters, one variable without the other, or an address that is not `https://` in production refuses the deployment |
| Account    | `APP_ACCOUNT_EMAIL`, `TOKEN_KEY` (base64 of 32 bytes, the key of its refresh token); and the register's `MEMBERSHIP_FOLDER_ID` (the folder with one for each year) and `MEMBERSHIP_SPREADSHEET_ID` (its sheet), both or neither outside production, where without them no admission can be recorded; all four are required in production |
| Storage    | `DATABASE_PATH`                                                                                                                                                                                                                                                                                                                          |
| Build      | `VERSION`, `COMMIT`, set by the image                                                                                                                                                                                                                                                                                                    |

The Google OAuth client is Žádosti's own Internal client, not Publikace's with one more redirect
URI, so a leak of one app's secret does not touch the other.

## Testing without Google

As Publikace: a fake app on fakes of the sign-in and the mail service, bound to `127.0.0.1`, with
`/_fake` for switching their answers; the suite uses the same fakes. A fake caller signs status
requests with `signEnvelope` in the tests, and the fake app's controls ask the status API as
Schůzky would, under the fake deployment's own secret. The fake answers Portál's question under
the secret the fakes share (`FAKE_ENVELOPE_SECRET`), so a running Portál fake can ask it. The fake
membership script knows the group `ucty-spravci@vednemesicnik.test` with Jana Nováková in it and
`dary-vyrizeni@vednemesicnik.test` with Tomáš Dvořák and
`sefredakce@vednemesicnik.test` with Eva Králová and
`clenstvi-vyrizeni@vednemesicnik.test` with Věra Malá, and
`/_fake` switches it to answer, to fail or to know no group. The fake
consent for the app's account comes back as the right account, another one, without the permission,
cancelled or failed, and can stop accepting the token. The fake roster
(`app/roster/fake-roster.server.ts`) is in memory too, switched to each of the client's answers and to
both ways an answer is lost, or to ask a fake Publikace running beside it, so the two apps can be
tried against each other. The suite adds a test-only
kind through `createZadosti`'s host options, which production refuses, to prove that no queue
leaks to another kind's group.
