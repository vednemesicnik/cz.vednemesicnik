# Architecture

How Publikace is built and how it talks to Google and to the other apps. The rules behind
it are in [product.md](product.md) and [security.md](security.md). Where the plan and the code part
ways today: [review-2026-11-24.md](review-2026-11-24.md).

## Context

```mermaid
flowchart LR
  subgraph People
    ED["Editors-in-chief<br/>and proofreaders"]
    LK["Editorial board, authors,<br/>providers"]
    GD["Graphic designer"]
  end
  subgraph Fly["Fly.io · cz-vednemesicnik"]
    HOST["Front server<br/>routes by Host"]
    APP["Publikace<br/>Remix 3, Node 26, SQLite"]
    WEB["The magazine's web"]
    PORTAL["Portál"]
  end
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in"]
    DRV["Drive, Docs, Sheets<br/>as publikace.app@"]
    GM["SCRIPT__Auth__Group_Membership"]
    MS["SCRIPT__Mail__Send<br/>publikace@"]
    RC["SCRIPT__Mail__Reply_Check<br/>publikace@"]
  end
  ED -- "session cookie; /manual without one" --> HOST
  LK -- "/l/{key}/…" --> HOST
  HOST --> APP
  HOST --> WEB
  APP --> OAUTH
  APP -- "OAuth token of publikace.app@" --> DRV
  APP -- "shared secret" --> GM
  APP -- "HMAC envelope" --> MS
  APP -- "HMAC envelope" --> RC
  PORTAL -- "HMAC envelope, /api/v1/portal" --> APP
  WEB -- "HMAC envelope, /api/v1/web" --> APP
  LK -- "Doc link" --> DRV
  GD -- "print folder link" --> DRV
```

## The stack and where it runs

- **Remix 3** with server rendering and a few hydrated islands, on **Node 26**: `Temporal`,
  `node:sqlite`, and TypeScript stripping with no build step.
- **SQLite** at `DATABASE_PATH`. `createPublikace` applies pending migrations from
  `db/migrations` before the app answers ([migrations.md](migrations.md)). The migrations are the
  schema's one source: `app/data/schema.generated.ts` describes the tables and their rows to the
  code and is written from them, and a test fails while it differs. One process on one
  machine is the whole deployment, which is what makes migrating at startup safe. The app holds
  one connection, which runs one transaction at a time, so every write takes its turn in the
  server kit's queue for that database (`oneAtATime`).
- **The design system's copy and the generic components** that write its `vdm-*` markup come
  from the workspace package `@vednemesicnik/ui` (`packages/ui`), which the other Remix apps
  share. The app's asset server serves its `ds/` and `public/` through a mount, `/assets/ui/…`;
  the components that know Publikace's domain or routes stay in `app/ui/`. The app follows the
  system's light or dark mode through the design system's `light-dark()` roles, and has no
  switch of its own.
- **The server code the Remix apps share** — the asset server's factory, the database's opening
  and migrating, the environment rule, the release gate, and the store and the tokens of the
  Google account an app works as — comes from the workspace package `@vednemesicnik/server-kit`
  (`packages/server-kit`), as the UI comes from `@vednemesicnik/ui`. Publikace keeps its defaults
  (its root, its database file, its migrations) and its policy.
- **`createPublikace(environment)`** in `app/publikace.server.ts` is the whole app as
  `{ fetch, close }`. It owns no process. A misconfiguration rejects before anything is opened.
  `server.ts` is the host for working on this repository alone (port 44100).
- **Production** (#1082): `publikace.vednemesicnik.cz`, one more host behind the front server
  (`server.ts` at the repository root) in the Fly app `cz-vednemesicnik`, in the web's process.
  The host loads `createPublikace` through Publikace's own TSX loader, starts it once its port is
  open and sends every request for Publikace's hosts to it, ahead of the web's middleware.
  - **Its variables are `PUBLIKACE_<name>`**, because one Fly app has one namespace and the web
    already reads `SESSION_SECRET` and `GOOGLE_CLIENT_ID`. The host hands them over without the
    prefix, with its own `NODE_ENV` and nothing else of its environment
    (`server/app-environment.ts`). What is not secret is an `ENV` line of the image
    (`docker/fly/Dockerfile`); the rest are `fly secrets`.
  - **Only its start fails alone.** A refused configuration, or `NODE_ENV` other than
    `production` on Fly, leaves Publikace's hosts answering 503 while the web serves on. Once
    started it shares one event loop with the web and Žádosti: an uncaught exception ends all of
    them.
  - **Its errors reach the web's Sentry through the host.** `createPublikace`'s second argument
    carries the host's `reportError` (`server/report-app-error.ts`), and Publikace calls it
    beside the log line for what no retry or person mends: a 500, a record that failed three
    times in a row, the startup cleanup, a refused membership request, a Drive token that does
    not decrypt, a database write that should not fail, a background job that broke or whose run
    cost over the measured limits. An outage of Drive, Google or the Mailer
    stays in the log; the screens and the jobs' history already say it. Without the host, as in
    `pnpm app:dev`, there is only the log.
  - **The image knows which version it runs.** `release.yml` tags the merge beside the deploy,
    so the deploy cannot count on the tag existing yet and works out the same tag itself
    (`scripts/release-version.ts`, `MODE=version`): the tag the merge gets, or the newest one
    when the release left Publikace unchanged. It goes into the image as `PUBLIKACE_VERSION`,
    beside the short commit as `PUBLIKACE_COMMIT`. The panel's foot shows the version, or the
    commit when no tag stands for it (`31a`), and both tag every error sent to Sentry. A deploy
    that cannot work out the version ships with the commit alone.
  - **Its database is `/data/publikace.sqlite`** on the machine's volume, beside the web's, and
    the host's backup copies both (`scripts/backup-database.sh`, before every deploy that ships a
    migration of either).
  - **Its DNS record is not proxied by Cloudflare**, which refuses datacenter addresses, the
    other apps' among them. Fly holds its certificate, and the deploy probes it on the Fly origin.

## Identities

| Identity                                                    | Used for                                                                | Never used for                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| The signed-in editor or proofreader                         | proving who they are at sign-in (OAuth code flow, userinfo)             | any Drive or Gmail call                                                  |
| `publikace.app@` (stored refresh token, full `drive` scope) | folders, Docs, PDFs, uploads, the bin, the Registr and every Evidence   | mail; any drive other than _Publikace_ and its own _Můj disk_            |
| `publikace@` (through the Mailer and the reply check)       | every e-mail; reading the replies                                       | — the app never holds its credentials                                    |
| The membership service's secret                             | asking whether an account is in a group of the domain                   | anything else; it lists neither groups nor members                       |
| Portál's secret (`SOURCE_SECRET_PORTAL`)                    | proving to `/api/v1/portal/waiting` that a call comes from Portál       | anything else; counts, times and links, never a title, a name or a reply |
| The web's secret (`SOURCE_SECRET_WEB`)                      | proving to `/api/v1/web/roster` that a call comes from the web          | anything else; names, roles and the state, never an address or a date    |
| Žádosti's secret (`SOURCE_SECRET_ZADOSTI`)                  | proving to `/api/v1/zadosti/enrolment/…` that a call comes from Žádosti | anything else; it adds to the roster and never takes from it             |

The links of the activity question are signed by the app for itself, with `ACTIVITY_LINK_SECRET`, which
proves nothing about anybody else.

**The decision about a signed-in person's access stays Publikace's own** (`app/auth/access.server.ts`),
apart from the server kit's kept group answers, which here serve only what Portál asks. It covers the
editors-in-chief named in Přístup and the proofreaders' address beside the groups, and the session
keeps it whole with the moment it was asked. The kit gives it the three times it lives by: trusted ten
minutes, asked again in the background from five on (`app/auth/access-rechecks.server.ts`), and one
minute after a "don't know". It asks the service itself, because a kept answer, itself up to ten
minutes old, would be trusted in the session for ten more.

Only `DRIVE_ACCOUNT_EMAIL` can be connected in Nastavení (`14g`, `14h`). A disconnected account
blocks every action that creates files, and a banner over every screen says so (`14c`).

## Data model

States are not stored as enums. They are derived from timestamps such as `handed_over_at`,
`consent_verified_at` and `closed_at` (see [Lifecycles](#lifecycles)). The diagram shows the
tables that carry the product. Sessions, the people who signed in, the access list, the changes of Settings, the proofreaders' address, the Drive
account, `job_runs` and `job_starts`, the record queue's own tables and what the jobs leave between their runs (the
print folder's copies, each article's last comment digest) stand beside them.

```mermaid
erDiagram
  ISSUE ||--o{ LINK : "has"
  ISSUE ||--o{ ARTICLE : "holds"
  LINK ||--o{ ARTICLE : "created"
  ARTICLE ||--|{ ARTICLE_AUTHOR : "written by"
  ARTICLE ||--o| LINK : "artworks link"
  ARTICLE ||--o{ FINAL_VERSION : "marked"
  FINAL_VERSION ||--|{ ARTICLE_CLAUSE : "one per author"
  FINAL_VERSION |o--o| FINAL_VERSION : "replaces"
  ARTICLE ||--o{ ARTWORK_BATCH : "receives"
  ISSUE ||--o{ ARTWORK_GROUP : "holds"
  ARTWORK_GROUP ||--o| LINK : "artworks link"
  ARTWORK_GROUP ||--o{ ARTWORK_BATCH : "receives"
  ARTWORK_BATCH ||--|{ ARTWORK : "sent together"
  ARTWORK_BATCH ||--o{ CONSENT_ANSWER : "answered"
  ARTICLE_CLAUSE ||--o{ CONSENT_ANSWER : "answered"
  ISSUE ||--o| PRINT_HANDOFF : "print folder"
  ARTICLE ||--o| PRINT_ARTICLE : "copied"
  ARTWORK ||--o| PRINT_ARTWORK : "copied"
  ARTWORK_GROUP ||--o| PRINT_GROUP : "copied"

  ISSUE {
    int id PK
    text name "unique regardless of case among issues not removed"
    text folder_id "and articles_folder_id, print_folder_id, groups_folder_id"
    instant folder_missing_at "and articles_folder_missing_at, 12j"
    instant completed_at "null while Nedokončené"
    instant closed_at
    instant removed_at "12w"
    text evidence_spreadsheet_id
  }
  LINK {
    int id PK
    text key "12 random characters"
    text kind "article or artworks"
    int article_id FK "an article's artworks link"
    int group_id FK "a group's artworks link"
    instant revoked_at
  }
  ARTWORK_GROUP {
    int id PK
    text name "unique in the issue regardless of case among groups not removed"
    text note "for the designer"
    text folder_id "and meta, artworks, licences"
    instant created_at "null until committed"
    instant removed_at "12f"
  }
  ARTICLE {
    int id PK
    text form_key "the attempt's key"
    text name
    text doc_id "and folder, meta, artworks, licences"
    instant created_at "null until committed"
    instant handed_over_at
    instant proofread_at "and the proofreader"
    instant removed_at "12z"
  }
  ARTICLE_AUTHOR {
    int article_id PK
    int position PK
    text name
    text email
    instant welcome_sent_at
  }
  FINAL_VERSION {
    int id PK
    text pdf_file_id
    text pdf_hash
    instant cancelled_at
    instant replaced_at
    text doc_content_hash "what a later revision is compared with"
    instant doc_revised_at "Upraveno po schválení"
  }
  ARTICLE_CLAUSE {
    int id PK
    text state "pending, sent, failed"
    text clause_key "the Mailer key"
    text reply_text
    instant consent_verified_at
    instant approved_at
  }
  ARTWORK_BATCH {
    int id PK
    text provider_email
    text tag "in the request's subject"
    text sent_holder_name "the name its request was last sent under"
    instant mail_sent_at "or mail_failed_at"
    instant discarded_at
    instant approved_at
  }
  ARTWORK {
    int id PK
    text drive_file_id
    text stored_name "sha256 and extension"
    text author
    text source
    text licence_file_id
  }
  CONSENT_ANSWER {
    int id PK
    text text "plain text"
    text idempotency_key
    instant sent_at
  }
  PRINT_HANDOFF {
    int issue_id PK
    text sheet_id
    instant filled_at
  }
  PRINT_ARTICLE {
    int article_id PK
    text text_file_id
  }
  PRINT_ARTWORK {
    int artwork_id PK
    text copy_file_id
  }
  PRINT_GROUP {
    int group_id PK
    text folder_id
  }
```

**A person is a row of `people` made at their first sign-in**, one for each address, with the latest name
Google or the membership service gave. It is the one place the name of a named account is read from,
and it gives nobody a right. **A change of Settings is a row of `settings_changes`**
(`packages/server-kit/settings-changes/`), one for each value, kept for good; it names the person by the
row's ID, so whoever it names is never deleted. `app/domain/settings-fields.ts` names the fields, and
every value is an address. The other records (who took a text, verified a consent or created an issue)
keep the name beside themselves.

An artworks link, a batch and an artwork belong to exactly one article or one artwork group, which
a `CHECK` on each table holds (cz.vednemesicnik.publikace#133). Code that does not care which reads both as a _holder_:
the folder with `Obrazová díla` and `Licence` in it, and the name the e-mails and the record show.
A group's `_meta.json` carries its name and note as they were at the last rename of the group or
of its issue: a note corrected alone touches no file on Drive (`12f`), and for an issue made in
the app the note is read from the database, by the print handoff, never from that file.

**The newsroom roster stands apart from the issues.** No article or artwork refers to it, and no
form looks an author up in it. The two meet when the proposals are read (`16l`) and when somebody is
erased from the roster (`16i`).

**An address on the roster has one owner**, which the unique index `roster_emails_email` holds. Every
write looks the owner up in its own transaction (`app/domain/person-conflict.ts`), so an editor hears whose
the address is and never meets the index.

**A proposal is worked out, never stored.** `app/domain/suggestion-rule.ts` takes the authors and the
providers of the last twelve months, of articles and batches that were created and neither removed
nor discarded, and keeps a contribution that came after the roster's last word about its sender. An
address somebody in the newsroom has keeps none; one that somebody outside it has keeps those from
after the day they left. The list and the panel's count both go through that one
function, and `app/domain/suggestions.ts` groups what it keeps by address. A corrected author, a removed
article, a departure or an erasure therefore changes the proposals by itself. Only what holds
a proposal back is a row, `roster_dismissals`, with the address, the kind of contribution and the time,
and no name. Its `reason` says for how long: an editor's dismissal holds against everything of that kind
for twelve months, an erasure's mark only against what was sent before it. An address can have both, so
undoing a dismissal leaves the mark. A proposal's path carries the ID of its last contribution,
never the address, and each decision posts the address it was made about and checks in its own
transaction that it is still proposed, so two editors never add one person twice. Without
any role nobody can be added, so nobody is proposed.

**The role an article proposes is marked, not found by its name.** `is_preselected_for_articles` stands
at one role at most, which a partial unique index holds, so a rename keeps the proposal and a removal
ends it. Only a role that gets the name _Redaktorka/redaktor_, added or renamed, while none is marked
takes the mark, so a new database needs no step of its own.

**A role is edited against what its form showed.** The form carries the name and the heading it was
drawn with, and `app/data/roster-roles.server.ts` writes only while the row still has both; a role needs
no time of its last change for that. Its transactions also check that the name is free, compared without
case and diacritics, and that nobody has a role about to be removed. A removal takes the role from the
records of accepted enrolments too, so the same acceptance sent again is answered without it. A form of a
person that names a role removed meanwhile is answered at its roles instead of failing on the foreign key.

**The order of the roles is moved against the order the page showed.** A move, by a button or a drag,
is one form with the IDs in the order the person saw and where the role goes. Its transaction writes
`position` of every role anew, or nothing when that order is no longer there. The list with its
form and drag and the rule are the packages' (`ordering-items/` in `packages/ui`, `order.server.ts` in
`packages/server-kit`), as Portál's links and sections use them; that only an administrator moves a role is this app's.

**An enrolment accepted in Žádosti is written once.** `roster_enrolments` keeps the enrolment's ID in
Žádosti with the person it reached, how it reached them (`new`, `returned`, `member`) and the roles
chosen then, so the same acceptance sent again after a lost answer writes nothing and is answered by
what the first one wrote, with the name the person has by then. When the person is erased the row stays
without them, so the acceptance sent again does not bring them back.

**The activity question comes in rounds, two a year.** `activity_rounds` holds one row for a person and
a round, known by the day it begins on (`app/domain/activity-round.ts`), with the day the question left, the end and the outcome, and `activity_notices` one row for each step and address, whose
ID is the key the mail service knows the e-mail by. Both go with the person (`ON DELETE CASCADE`), so an
erased person's links lead nowhere. The daily job `activity-check` writes them ([§ Background work](#background-work)).

- **The link is the round's ID, the answer and a signature**, `/l/{round}-{answer}-{HMAC}/activity`
  (`app/auth/activity-link.server.ts`). Hyphens part it, because the router's parameter does not match a
  dot. How long an answer holds is read from the round, never from the link
  (`standingOf()` in `app/domain/activity-answer.ts`), so a drop that comes late does not leave a dead
  link behind.
- **An answer is one transaction** (`app/data/activity-rounds.server.ts`): it reads the round and the
  person again, changes the state the way the roster does and ends the round. The same answer sent twice
  finds itself done and writes nothing.
- **`came_on` is the last day the person was added, returned or accepted**, a member already in the
  newsroom included. It is null where the app recorded no such day. Staying
  does not write it: the answer holds in its round and the next one, which a day could not say, so the
  round alone keeps it. The person's row stays as it was and an editor's open form still saves.
- **One rule says who is active** (`activePeople()` in `app/domain/activity.ts`, its data read by
  `readActivePeople()`): who contributed, who came to the newsroom and who answered
  ([product.md](product.md)). The job reads it before the question and before every later step. Reopening
  an issue clears `closed_at`, so the first day whose contribution counts could not be worked out again
  later: each round keeps it in `contributions_since`, and `readContributionsSince()` takes it from the
  first row of the round once there is one. One gap stays: when nobody was asked on the round's first
  day and an issue is reopened before somebody is, the day is worked out without that issue.
- **The state of a round is worked out, not kept** (`app/domain/activity-ladder.ts`): the step in force
  follows from the day the question left, the notices confirmed and today. An e-mail that no longer
  holds is therefore never sent again and needs no mark.
- **What the editors-in-chief see is worked out too** (`activityOverview()` in `app/domain/activity-overview.ts`,
  its data read by `app/data/activity-overview.server.ts`): from the roster, the rounds, the notices and who is
  active, as they are at that moment. An e-mail that did not leave is a notice of the step in force
  written and confirmed at no address, so nothing more is stored for it, and the page cannot tell a
  wrong address from an outage. `confirm()` writes only the round's end and outcome, under the round's
  ID, so a page left open never ends another one, except where a round without an end started again as the next; `reopen()` takes back the answer of that
  very time and refuses once another round of the person runs. Who entered an answer is not kept.

```mermaid
erDiagram
  ROSTER_PERSON ||--o{ ROSTER_EMAIL : "reached at"
  ROSTER_PERSON ||--o{ ROSTER_PERSON_ROLE : "has"
  ROSTER_ROLE ||--o{ ROSTER_PERSON_ROLE : "held by"
  ROSTER_PERSON |o--o{ ROSTER_ENROLMENT : "reached by"
  ROSTER_PERSON ||--o{ ACTIVITY_ROUND : "asked in"
  ACTIVITY_ROUND ||--o{ ACTIVITY_NOTICE : "written about in"
  ROSTER_ENROLMENT }o--o{ ROSTER_ROLE : "accepted with"

  ROSTER_PERSON {
    text id PK "the person's identity outside the app too"
    text name
    bool is_in_newsroom
    day joined_on "null where nobody knows it"
    day left_on "the day the app marked them as outside"
    day came_on "last added, returned or accepted, null where the app recorded no such day"
    instant changed_at "and by whom: null for an erased editor and for the person's own leaving or return"
  }
  ROSTER_EMAIL {
    text person_id PK
    int position PK
    text email
  }
  ROSTER_ROLE {
    text id PK
    text name "one person's role, unique"
    text web_label "the heading on the web"
    int position "the web's order"
    bool is_preselected_for_articles "proposed for an article, one role at most"
  }
  ROSTER_ENROLMENT {
    text id PK
    text request_id "the enrolment's ID in Žádosti, unique"
    text person_id "null once the person is erased"
    text outcome "new, returned or member"
    instant accepted_at
  }
  ACTIVITY_ROUND {
    text id PK "the link carries it"
    text person_id
    day begins_on "1 March or 1 September, one row of a person for each"
    day contributions_since "the first day whose contribution counts"
    day asked_on "the day the question left"
    instant ended_at "null while it runs"
    text outcome "confirmed, active, left, dropped or returned"
  }
  ACTIVITY_NOTICE {
    text id PK "the mail service's key of the e-mail"
    text round_id
    text step "the question, a reminder, the final warning or the drop"
    text email "one row for each step and address"
    instant written_at
    instant sent_at "null until the mail service confirms it"
  }
  ROSTER_REMOVAL {
    text id PK "of an erased person, and nothing about them"
    instant removed_at
  }
  ROSTER_DISMISSAL {
    text id PK
    text email "one row for each kind and reason"
    text contribution "article or artworks"
    text reason "dismissal or erasure"
    instant dismissed_at "an erasure holds only for what came before"
  }
```

The state is a column here and not a timestamp, because somebody may be outside the newsroom
without anybody knowing since when. An edit carries the `changed_at` its form was drawn with, and one
drawn before somebody else's change writes nothing (`16g`).

The web keeps everybody on the roster as one of its authors, asks for them itself
([§ Background work](#background-work)) and knows them by the person's `id`, which is therefore never
given to anybody else. Its page `/editorial-board` reads that copy, never this app: a role's
`web_label` is the heading there and `position` its place.

## Flows

### An article from the newsroom link

```mermaid
sequenceDiagram
  actor B as Board member
  participant A as Publikace
  participant D as Drive and Docs
  participant M as Mailer (publikace@)
  B->>A: GET /l/{key}/article
  A-->>B: the form with a fresh form key (20a)
  B->>A: POST name, authors, form key
  A->>A: link valid, issue active, 30 an hour, reserve the mails under the daily cap
  A->>A: insert the attempt (article and authors, not committed)
  A->>D: article folder, Obrazová díla, Licence, copy of the template, the name into the Doc, _meta.json
  Note over A,D: each ID stored as it is created, each file tagged with the form key
  alt Drive failed midway
    A->>D: bin what this attempt made
    A-->>B: 20c, nothing created
  else every file exists
    A->>A: commit, and the article's artworks link
    A-->>B: 20d
    A->>M: one welcome e-mail per author: the Doc and the artworks link
  end
```

The same form key sent again answers with the same page and sends nothing a second time.

### Artworks and their consent

```mermaid
sequenceDiagram
  actor P as Provider
  participant A as Publikace
  participant D as Drive
  participant M as Mailer
  participant R as Reply_Check
  actor E as Editor-in-chief
  P->>A: each file as it is chosen (60 an hour, 15 MB)
  A->>D: upload to the article's or the group's Obrazová díla as sha256.ext
  P->>A: Odeslat díla, author and source of each
  A->>D: a licence PDF per artwork into Licence
  A->>A: commit the batch
  A->>M: consent request with the PDFs, subject ends with [tag]
  loop every 30 minutes, at :10 and :40
    A->>R: is there a reply to [tag] from the provider, for each open batch?
    R-->>A: the reply's text and the whole conversation
    A->>A: every reply written down, any other than „Souhlasím“: Ke kontrole
    A->>D: exactly „Souhlasím“: the conversation as a PDF into Licence
    A->>A: archived: Schváleno
  end
  E->>A: Je to souhlas, or an answer in the thread (13)
```

The reply check asks for the name the batch's request was last sent with, so a renamed article
still finds its replies.

### Proofreading, the final version and the authors' consent

```mermaid
sequenceDiagram
  actor E as Editor-in-chief
  actor K as Proofreader
  participant A as Publikace
  participant D as Drive
  participant M as Mailer
  participant R as Reply_Check
  E->>A: Předat ke korektuře (12k)
  Note over A: every day at 7:00, from the app's own schedule
  A->>M: one digest to the proofreaders' address (12n)
  K->>A: Vzít si korekturu on /proofreading (15d)
  K->>A: Označit finální verzi (15f)
  A->>D: has the Doc an open suggestion? the hash of its content
  A->>D: export the Doc as a PDF
  A->>D: the same again
  Note over A: a suggestion, or no answer: nothing is stored, the dialog says why
  A->>D: the PDF into the article folder
  A->>A: final version and one pending clause per author
  Note over A: every half an hour, at :20 and :50
  A->>D: the PDF of each version that waits
  A->>M: the final version to each author (20f)
  A->>R: what did the authors answer?
  A->>D: the conversation with „Souhlasím“ as a PDF into Licence
  A->>A: all authors archived: Schváleno
  E->>A: opens the issue detail
  A-->>E: the detail at once, from the database
  E->>A: once it stands: POST …/doc-revisions/check
  A->>D: did the Doc move after the PDF? then its content without suggestions
  Note over A,D: a Doc asked about within five minutes is not asked again
  A->>A: other content: Upraveno po schválení, Označit novou verzi (12q)
```

**The suggestions are read on both sides of the export and before the PDF is stored**
(`app/drive/final-version.server.ts`), by the same reading as the comment digest's. One accepted or rejected
while Google was making the PDF is found by the first reading and one added meanwhile by the second, so only
one that came and went within the export could be missed. A refusal leaves nothing on Drive to clean up, and the usual one comes
before any PDF is made.

**A later revision counts only when it changed the content** (`app/drive/doc-changes.server.ts`). Drive makes
a revision for a suggestion too, though the text stays as it was approved. So a version keeps the SHA-256 of the
Doc's content (`doc_content_hash`), and once the Doc's `modifiedTime` moves, the Doc is read again without its
suggestions and compared. When the content differs, the newest revision says since when. Drive moves `modifiedTime`
and lists a revision late, up to minutes after the edit, so before a text goes to the print folder the content is
compared whatever `modifiedTime` says.

- **Compared is what a reader sees**: the words and their formatting, tables, lists, footnotes, headers and
  footers of every tab (`app/domain/doc-content.ts`). Positions, marks of suggestions and parts no text
  points to are left out.
- **What cannot be ruled out is a change.** Every later revision counts when the version kept no hash: one marked before the
  column was added, one whose Doc was touched while Google made the PDF (the Docs API's `revisionId` moved),
  and one of a Doc with a picture, a drawing, an equation, a checklist or anything else the Docs API does
  not describe whole.
- **Without a hash, later means after the content was first read for the marking**, before the PDF, or after `modifiedTime`
  when that is the later one (`doc_modified_at`, `app/drive/final-version.server.ts`). `modifiedTime` alone may still miss an
  edit the PDF already holds, and the edit would count as made after the approval once Drive lists it. The time of the reading
  is the one Google writes on its answer, since Drive dates the revisions by Google's clock and the app's may run ahead. An
  edit made while Google makes the PDF is after it, and counts.
- **A content that differs with no later revision listed has no day yet.** Nothing is recorded or printed, and the
  next check asks again. The _Podklady_ sheet already says that a new approval is awaited, and whether
  the folder holds the last approved version, an older one or none, and the run is in order. When
  a full run since the approval met the same difference and one half an hour or more after it still finds no revision, the
  later one fails: then it is Google describing the same Doc in another way, not an edit.
- **The issue detail and the print handoff ask the same function**, and an edit either of them
  finds is recorded on the marking (`doc_revised_at`), so the other knows of it, even after somebody took it back.
- **A late time only delays the issue detail's answer**, with one exception. The detail writes down which
  `modifiedTime` it examined (`doc_checked_at`) and asks again only past it. In a Doc without a hash, a comment or a
  rename a few minutes after an edit Drive has not listed yet would so hide the edit from it. The print handoff counts from
  the marking, not from that record, so its next run finds the edit and records it.
- **A Doc that was not read is neither.** The detail records nothing and asks again; the print handoff leaves
  the text as it is and its run fails.

### The record

```mermaid
flowchart LR
  W["Any write to an issue, article,<br/>clause, group or batch"] --> T["SQLite trigger marks<br/>the Registr or the Evidence"]
  T --> Q["Record queue<br/>every 30 s, 20 marks a pass"]
  N["Nightly: everything marked<br/>24 h after the last full pass"] --> Q
  Q -- "rewrite the whole list" --> S["Registr: list Vydání z aplikace<br/>Evidence: Články, Redakční doložky,<br/>Obrazová díla"]
  Q -- "sheet did not answer" --> B["back off 2, 4, 8… up to 60 min,<br/>log [drive] … was not written"]
```

The app writes the record after the database, never inside an action. A sheet that does not
answer delays the record and blocks nothing, and a pass that finds nothing due asks Google
nothing. The app writes only its own list, puts its
protection back before every write, and never reads a sheet. A column the record begins to
show needs its trigger changed in a new migration. A group's artworks are rows of _Obrazová díla_
with the group's name in _Název článku_ and its folder in _ID složky_, as the scripts write them,
and the Registr's _URL – Vytvořit skupinu obrazových děl_ stays empty: the app hands out no link
that creates groups (`03` row 6). A removed issue leaves the Registr on the next pass, and its
Evidence, binned with its folder, is no longer written.

## Lifecycles

| Thing          | Derived from                                                                                                                      | In `app/domain/`   |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Issue          | `completed_at` (Nedokončené without it), `closed_at`, `removed_at`                                                                | `issue.ts`         |
| Article        | handover and take columns; with a final version standing, the counts of its clauses; `doc_revised_at`; `removed_at`               | `article.ts`       |
| Clause         | stored `pending/sent/failed`, then the reply, `consent_verified_at`, `approved_at`, archive failure                               | `approvals.ts`     |
| Artwork batch  | `mail_sent_at` or `mail_failed_at`, the reply, `consent_verified_at`, `approved_at`, `discarded_at`                               | `artwork.ts`       |
| Artwork upload | no `batch_id` while unsent; `removed_at`; binned 24 h after upload if still unsent                                                | `artwork.ts`       |
| Artwork group  | `created_at`; `removed_at`; no state of its own                                                                                   | `artwork-group.ts` |
| Link           | valid; gone once revoked, or its issue closed or removed, or its article or group removed; a key never issued draws the same page | `link.ts`          |

## Background work

**In the app's process**

| Work                  | When                                                           | Does                                                                                                                                              |
| --------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record queue          | every 30 s, and everything again 24 h after the last full pass | writes the Registr and each Evidence from the database                                                                                            |
| Cleanup after a crash | at startup and at the next send through the same path          | bins uncommitted article and group attempts and artwork batches                                                                                   |
| Unsent uploads        | at startup and on every upload                                 | bins uploads that waited 24 hours unsent                                                                                                          |
| Proofreaders' digest  | every day at 7:00 Prague time                                  | mails the proofreaders' address what was newly handed over or cancelled, with what still waits (`12n`)                                            |
| Comment digest        | every three hours from 0:00 Prague time                        | mails each author what is new in the Docs of their articles (`20e`)                                                                               |
| Print handoff         | every hour at half past                                        | copies the approved texts and the artworks with consent into the open issues' print folders and rewrites their _Podklady_ sheets (`12t`)          |
| Artworks' reply check | every half an hour, at :10 and :40                             | reads what the providers answered and files each consent in `Licence` (`13`)                                                                      |
| Article approvals     | every half an hour, at :20 and :50                             | sends the final versions to their authors, reads what they answered and files each consent in `Licence` (`20f`, `13`)                             |
| Activity question     | every day at 9:00 Prague time                                  | asks who goes on, reminds, warns and drops (`22g`–`22j`)                                                                                          |
| Sessions and people   | at startup and every 24 h                                      | deletes the sessions that expired and then whoever signed in and is named by no session, no account in Přístup and no change of Settings          |
| Deleted for good      | at startup and every 24 h                                      | deletes the dismissals older than twelve months and writes the database's file anew, so an erasure from the roster that met it in use is finished |

**The proofreaders' digest is a job with recorded runs** (`APP_JOBS` in `app/domain/jobs.ts`), run by the server
kit's `job-runner.server.ts`, as Schůzky's jobs are. The app looks at the clock every minute.

- **A time missed while the app was down is made up for**, once, until 12:00. Later the digest waits
  for the next morning, and the banner stands over the screens from then on (`14i`).
- **A run the process died in is taken up again after 15 minutes**, within the same limit. The
  digest's idempotency key is the same while its contents are and no digest was confirmed since, and
  the Mailer remembers a key for three days, so the e-mail does not go out twice.
- **A run that ended is the day's only one by the schedule**, also one that failed, and runs never
  overlap. A run by hand sends only what no digest has told yet, so the one at 7:00 then finds only
  what came after it.
- **On shutdown** the app starts nothing more and waits for the run before it closes the database,
  as long as the host lets it.
- **Its runs and starts are kept 30 days**, as long as the page shows them, and the last run without
  an error, with who started it, until a newer one.

One edge stays: the e-mail goes out, its confirmation is lost and what it tells changes before the
next attempt. The second digest then repeats some of the handovers, which the job's page says.

**The activity question is the second such job** (`app/jobs/activity-check.server.ts`), made up for
until 21:00, so that no e-mail goes at night.

- **It goes in batches of eight, 200 e-mails a run at most.** Each batch is worked out in one
  transaction, which also ends the rounds that no longer hold, drops whoever is due and writes the
  notices; the e-mails go outside it, and what was confirmed is written together. What is left waits
  for the next day, the drops' notices first.
- **A notice is written before its e-mail and keeps its ID**, the Mailer's key, over every attempt. A
  run repeated within three days sends nothing twice, whatever it died of.
- **An address the Mailer refuses for its shape does not fail the run**; any other e-mail without a
  confirmation does, and goes again the next day.
- **A round opened and never confirmed as asked passes to the next term**, with its link, and so does
  one whose ladder was over without a drop. Rounds that ended over a year before the last one began
  are deleted.

**The comment digest asks Google about every open article** (`app/jobs/comment-digest.server.ts`).
A run takes the articles of the open issues, those told of longest ago first and 200 at most, reads
each one's Doc and sends every author one e-mail with all of theirs that have something new. A missed
time is made up for however late.

- **New are** the comments and replies written after the article's `reported_until`, without the
  deleted, the empty and the resolved threads, and the open suggestions whose hash is not among its
  `suggestion_hashes` (`app/domain/comment-news.ts`).
- **Suggestions come as a list, without the text of the Doc**, three Docs at a time, and the app keeps
  hashes alone. The list also has the accepted and the rejected ones, which do not count. Its IDs are
  those the text is marked with, and it has the suggestions of every part of the Doc, as a comparison on
  the real Drive showed (log 0206). An answer cut short or in another shape is a Doc not read, never one
  without news.
- **Every call has a time limit, and so has the run.** It begins to read no Doc after four minutes and
  to send no e-mail after eight, so it ends before the ten at which a run counts as lost. What it did
  not reach is not a failure and is first in the next.
- **An article moves to the moment the run started**, so what was written while it read is told of
  again rather than never. It moves only once every author's e-mail was confirmed, and one that shares
  an author with an article still waiting waits with it: the next run then puts the same e-mails
  together under the same keys, which the Mailer does not send again.
- **Everything is written at once, after the last e-mail.** A run the process died in has therefore
  changed nothing and is repeated after 15 minutes, under the same keys.
- **A Doc that cannot be read fails the run** and holds up no other. The log names its article.

**An unconfirmed e-mail can bring an author the same news twice**, as the job's page says. The next run
puts the e-mails together the same way and nobody notices, unless in the meantime something new came in one
of the articles waiting, one of them could not be read or left the run (its issue closed, its time ran out),
or the Mailer forgot the keys after three days. Then the e-mails differ or their keys are gone, and it goes
again also to the authors whose own was confirmed.

An address the Mailer refuses for its shape is refused every time, so it holds up only its own articles
and no others through their authors. Until somebody corrects it in _Upravit autory…_, every run names it
and the banner stands. The co-authors of those articles hear of the same news again every three days, and
once in the next run when another article of theirs moved. An address only Gmail refuses counts as
unconfirmed, so the articles joined to it wait too.

**The print handoff keeps each open issue's `_Podklady_pro_tisk`** (`app/jobs/print-handoff.server.ts`) in
line with what the database says is approved: a folder for each article and artwork group that has
something, its text as a Google Doc, its artworks as `obr-01.jpg` and on, and the _Podklady_ sheet the
graphic designer reads. A run takes 20 issues at most, those gone through longest ago first. It starts at half
past, away from the two digests, and a missed time is made up for however late.

- **Every file carries a tag from the moment it exists** (`appProperties.publikaceHandoff`, for
  instance `artwork_‹id›` or `text_‹article›_‹version›`), and a run looks for the tag before it makes a
  file. So a run cut off anywhere, or an answer lost on the way back, leaves no second copy. Drive shows
  a tag only to the application that wrote it, so a file `SCRIPT__Publication__Print_Handoff` made is known only
  by the ID it reported, and one it made without reporting is not known at all.
- **Drive makes every copy itself.** No artwork's bytes come through the app. A text is copied without its
  comments and suggestions under a tag of its own (`draft_‹article›`), which is its name too, and becomes the
  designer's, with the article's name, only once it is known to be the approved version
  (`app/jobs/print-text-copy.server.ts`): the Doc has the approved content before the copy and after it, with one
  `revisionId`, which moves even for an edit taken back.
- **A copy of a Doc that cannot be compared waits.** It is made as `waiting_‹article›_‹version›` and goes to the bin,
  out of the designer's sight. A run at least 30 minutes later, in practice the next one, asks Drive for revisions
  since the marking: without one it takes the copy out of the bin and gives it out. The copy has to wait, not the Doc: it does
  not change any more, while an edit made just before the later run would be in a copy made by it. Nothing is said of a
  waiting text, which is no failure. How long it waits is read from the copy's creation time on Drive.
- **A new version of a text replaces the designer's in place**, so that the link stays. Only for that
  does the clean copy come through the process as .docx, one at a time and 10 MB at most. A text too
  large for it, or a replacement Drive refuses, gets a new link, which the sheet shows. When Drive only does
  not answer, the old text stays and the next run tries again.
- **A Doc changed after its approval writes nothing.** The last approved text stays, and the sheet says
  that a new approval is awaited. A suggestion alone is no change; to tell one, a run reads as JSON each Doc that
  moved after its PDF, and each whose text it is about to give out, one at a time and 20 MB at most. An
  edit it finds goes on the marking in the transaction that writes the issue down.
- **A number `obr-NN` never moves to another picture**, not even one a run that died had given. A copy whose
  artwork lost its consent goes to the bin, and so does the folder of an article or a group with
  nothing left. An artwork's copy somebody deleted is not made again, one moved to another folder stays there
  and is not made again even once the folder it came from is deleted,
  and a print folder that is gone is not made again.
- **The sheet is written whole in one batch**, which the Sheets API applies all or not at all. Names,
  credits and notes come from public pages and go in as text, never as a formula.
- **The run has a time limit.** It starts nothing more after four minutes, writes the sheet of the issue it
  is in, and every call still going on is cut off after nine. What it did not reach is not a failure; an
  issue counts as gone through only once all of it was.
- **What fails holds up no other** article, artwork or issue, and makes the run a failed one. The log names it by
  its ID.
- **Each issue is written down in one short transaction** after its sheet.

**The artworks' reply check reads the mailbox and files the consents** (`app/jobs/artwork-replies.server.ts`).
A run takes 100 open batches at most, those checked longest ago first, and asks `SCRIPT__Mail__Reply_Check`
about all of them in one call. It starts at ten and forty minutes past, so that it meets neither the digests
nor the print handoff, which copies the artworks its consents let through. A missed time is made up for
however late.

- **A failed question is never „no reply“.** When the call fails, the run changes nothing, fails and asks again the next time. When the answer leaves an item out, gives it twice or gives it without all of its parts, that batch alone stays as it was; the log names it and the run ends well, unless no batch could be read at all. An answer over 32 MB is asked for again in
  halves, so that one huge conversation stops only its own batch: 16 calls, 4 minutes and 32 MB kept at most for all of them together.
- **Every reply is written down first, in one transaction**, and only then is anything archived, so a reply
  for _Ke kontrole_ never waits for Drive. What to archive is read from the batches as they stand after that
  write: an exact „Souhlasím“ of a batch that is not discarded, or a reply a person recorded as a consent.
- **What counts as an exact „Souhlasím“ the checker decides**, since only it holds the whole conversation. A quote
  its client did not mark, as Outlook and Seznam write it, is compared with the newsroom's e-mails in the
  thread, and one that is not whole goes to a person (log 0207). Only a signature under `-- `, the line of a phone's
  footer and lines the client itself marks as quoted are taken on trust. The text of a reply for a person comes with `> ` before the lines known to be
  quoted, by which the card folds them.
- **The PDF is made on Drive**: the conversation goes into `Licence` as a temporary Doc, which Drive exports,
  and the PDF is uploaded beside it under its hash (`app/drive/conversation-archive.server.ts`). The PDF carries
  the batch and the reply (`appProperties.publikaceAttempt`, `conversation:‹batch›:‹message›`), so a run that
  died before writing it down, or lost Drive's answer, leaves no second one. The Doc goes to the bin; one a run
  left behind goes there when the next run archives the same consent.
- **Each consent is written down as soon as its PDF is there.** One taken back meanwhile stays taken back and
  its PDF goes to the bin.
- **An archive that fails is _Chyba_ on its batch**, not a failure of the run, and every next run tries it
  again. Without access to Drive the replies are still written, nothing is archived and the run fails.
- **The run has a time limit.** It begins no archive after seven minutes, and every call still going on is cut
  off after nine. The mailbox has four minutes to answer.

**The article approvals send the final versions and file the authors' consents**
(`app/jobs/article-approvals.server.ts`). A run sends first (`send-clauses.server.ts`), 100 e-mails at most in the
order the versions were marked, and then reads the replies and archives as the artworks' check does, through the
same `read-replies.server.ts`: 100 clauses at most, the same words for a failed question, the same tag on a PDF. It
starts at twenty and fifty minutes past, ten after the artworks' check, so that the two do not ask the mailbox at once.
A missed time is made up for however late.

- **Taking a clause ends _Zrušit finální verzi_** (`first_claimed_at`), in one short transaction before any
  e-mail goes, and only once the app has access to Drive. Right before each e-mail the app looks once more: an
  author corrected, a version replaced, an article removed or an issue closed meanwhile gets nothing.
- **Nobody gets one twice.** The Mailer's key is made of the clause's sending (`sendKey`, hashed under
  `article-approvals:`), and it remembers a key for three days. A run the process died in wrote nothing, so the
  next one sends the same clauses under the same keys. An e-mail the Mailer did not confirm stays _K odeslání_
  and is tried again in the next run, ten minutes later at the earliest: the Mailer remembers a key only once
  the e-mail went, so a second try during a slow first one would send a second copy. After the second failure it
  is _Chyba_, and _Poslat žádost znovu_ sends it under a new key. The app remembers the first failure only while
  it runs: after a restart the e-mail may be tried sooner, and it has two tries again. A second copy can go only
  then, when the first try is still sending, or where three days pass between an e-mail nobody wrote down and
  the next try, as when its issue is closed meanwhile and reopened later.
- **What became of the e-mails is written together**, after the last one.
- **The PDF comes through the process**, one at a time and 10 MB at most, read once for all the authors of a version,
  and goes only when its SHA-256 is the one the clause quotes (`app/drive/final-version-pdf.server.ts`). One that is
  gone, another or longer is _Chyba_ on its clauses. When Drive only does not answer, nothing is written and they
  wait for the next run, which this one's failure says.
- **Trouble with sending never keeps the reading from its turn**; either one fails the run.
- **A reply also proves that an unconfirmed e-mail came**, so its clause leaves _Chyba_. A consent to a version that
  was replaced meanwhile counts for nothing, and its PDF goes to the bin.
- **The run has a time limit.** It begins no e-mail after three minutes and no archive after seven, and every call
  still going on is cut off after nine. What it did not reach waits for the next run and is not a failure.

**What a run costs is measured in production** (the kit's `run-meter.server.ts`), for every job in
`APP_JOBS`, because every application on the machine shares the process. `job_runs.measurement`
keeps, for the run and for a quiet window just before it, the event loop's delay (median, 99th
percentile and maximum) and the longest a write that was not the run's own waited for its turn, all
in milliseconds. The window is as long as the job's last run, 5 seconds at least and 60 at most, and
the job waits for it, also when started by hand. When another job worked in it, it was not quiet and
is kept as `null`. While a scheduled run waits in its window, the page does not show it yet and
_Spustit teď_ starts nothing more, since that run is about to begin. A run more than 50 ms above its window at the 99th percentile, or one that made
another write wait over 100 ms, is reported to Sentry. No screen shows the figures.

**What a job must not touch.** Every job leaves out a removed article or group, its clauses and its batches,
discarded ones included (`12z`, `12f`). `/settings/jobs` shows each job's last run (`14d`). Once two runs in a
row fail or are missed, a banner appears over every editor's screen (`14i`). One failed run is enough
for the proofreaders' digest, unless only its address is missing, and one missed time for the jobs made up for
only within a limit, the digest and the activity question.

**Starting a job by hand.** _Spustit teď_ on a job's row (`14d`, _V pořádku_ and _Zatím se
neohlásila_) and on its page (`14e`, every state but _Běží_) records a request in `job_starts` with who asked,
and the runner starts the job in the process. The run is then the starter's, shown in the history with their
name. A run by hand says nothing about the schedule: _Neběží_, the next run and the banner's _stopped_ read the
latest scheduled run only; the time _Neběží_ shows is that run's too (_Poslední běh podle plánu_).

**The API is a contract with the other apps.** It is versioned (`/api/v1`), and a field is never
renamed in place. A change to what an endpoint takes or returns is a change in its caller too.

**Portál asks what waits for an address** (`POST /api/v1/portal/waiting`, Portál's
[§ Sources](../../portal/docs/architecture.md#sources)). The
call carries an envelope signed with `SOURCE_SECRET_PORTAL` (the kit's `verifyEnvelope`, five
minutes either way); without the secret the path answers 404. Each
role is decided by the rule of the sign-in:

- an editor-in-chief is told how the newest active issue stands, one `issue-progress` card with
  how many of its articles are _Schváleno_ of how many there are and a link to its detail, and
  what _Ke kontrole_ holds, one `review` card with the panel's number of articles and artworks
  together, since when the oldest of them waits (its reply, or the failed archive of one without)
  and a link to `/review`;
- a proofreader, the address in Nastavení › Korektura or a member of it, is told how many articles
  wait to be taken, one `proofreading` card with the panel's number, since when the earliest was
  handed over and a link to `/proofreading`.

A waiting card is sent with a count of 0 when nothing waits; a person with both roles gets all
three cards, and anybody else an empty list. A named account is an editor-in-chief from the
database alone, and the proofreaders' address is a proofreader the same way; anybody else is asked
of the membership service, for each role, whose answer per group is kept in the process by the
kit's group answers, one store for both roles: ten minutes, asked again in the background from five
on, and a "don't know" for one. An unknown group is kept as a no, as the sign-in keeps it, so the
service is asked no more often than for the person's own requests. A role the service cannot vouch for gives none of its cards meanwhile.

**Settings never waits for the membership service.** The page is drawn with a hidden note under each
group of Přístup and under the proofreaders' address, and asks (`POST /settings/groups/check`) once it
stands, once a load and not from under a dialog. The answer shows the note of a group the service does
not know; a service that does not answer shows none. An administrator is told about both, another
editor-in-chief about the address alone.

**The web asks who is on the roster** (`POST /api/v1/web/roster`), about a minute after it starts
and every 30 minutes, and keeps the people as its authors. The call carries an envelope signed with
`SOURCE_SECRET_WEB`, as Portál's does with its own; without the secret the path answers 404. The
answer is the whole roster, read in one transaction, since it is small and the web compares it with
what it has:

- `roles`, in the order the web shows them: the ID, the name and the web's heading;
- `people`: the ID, the name, the IDs of their roles and whether they are in the newsroom;
- `removedIds`, those erased on their request, so that the web tells an erasure from a person missing
  by mistake, whom it leaves alone.

**Žádosti asks about an enrolment and writes an accepted one** (`POST
/api/v1/zadosti/enrolment/lookup` and `…/accept`), in an envelope signed with `SOURCE_SECRET_ZADOSTI`;
without the secret both paths answer 404.

- `lookup` takes `requestId`, `name` and `email` and answers the roles in the web's order, `people`,
  only those who have the name or the address, with what matches (`both`, `email`, `name`), their state,
  days, roles and addresses, and `earlier`, what this enrolment wrote before (`accepted`, or `erased`
  when the person was erased since), or `null`. A name is the same whatever its case, diacritics and
  spaces.
- `accept` takes those three with the person chosen (`personId`, `null` for a new one), whom the editor
  chose among (`seenPersonIds`), the roles (`roleIds`) and who accepted (`acceptedBy`, whom
  _Poslední změna_ names). A new person joins the newsroom that day; one outside it comes back with the
  day they first joined; anybody chosen gets the roles and the address they do not have. It answers `accepted` with the name on the roster, the outcome and the
  roles; `erased` when an earlier call wrote it and the person was erased since; or `changed` with
  nothing written: somebody else matches by now, a role is gone, the person would be left without a
  role, or the address belongs to somebody else than the person chosen, whatever their name. The last two
  a caller rules out before it sends.
- A 4xx answer means that this call wrote nothing. It says nothing of an earlier one whose answer was
  lost: only a 200 of either call settles that. Both go through the one queue of the writes, so
  neither overtakes an acceptance Publikace has received; one still on its way there can come after a
  lookup, for the five minutes its envelope is valid.

## Configuration

[.env.example](../.env.example) documents every variable by name and purpose; in production each
is set as `PUBLIKACE_<name>`. In production, `createPublikace` refuses to start when any of them is
missing. There are six exceptions:
`REGISTRY_SPREADSHEET_ID` is optional until the cutover, and without it the app writes only the
Evidence; `SOURCE_SECRET_PORTAL`, `SOURCE_SECRET_WEB` and `SOURCE_SECRET_ZADOSTI` are optional, and
without one the paths of its caller answer 404; and without `GAS_MAIL_REPLY_CHECK_URL` or
`GAS_MAIL_REPLY_CHECK_SECRET` the app starts and says so in the log, and every run of the artworks' reply
check or the article approvals that has something to ask about fails and names what is missing, since two jobs are
no reason to stop the rest of the app; the final versions still go out.

| Group             | Variables                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Sign-in           | `APP_ORIGIN`, `AUTHORIZED_DOMAIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `INITIAL_ADMIN_EMAIL`        |
| Group membership  | `GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET`                                                                     |
| Drive             | `DRIVE_ACCOUNT_EMAIL`, `DRIVE_TOKEN_KEY`, `ISSUES_FOLDER_ID`, `ARTICLE_TEMPLATE_DOCUMENT_ID`, `REGISTRY_SPREADSHEET_ID`       |
| Mail              | `GAS_MAIL_SEND_URL`, `GAS_MAIL_SEND_SECRET`, `PUBLIC_MAIL_PER_DAY`, `GAS_MAIL_REPLY_CHECK_URL`, `GAS_MAIL_REPLY_CHECK_SECRET` |
| Portál            | `SOURCE_SECRET_PORTAL`, optional, at least 32 characters                                                                      |
| Web               | `SOURCE_SECRET_WEB`, optional, at least 32 characters                                                                         |
| Žádosti           | `SOURCE_SECRET_ZADOSTI`, optional, at least 32 characters                                                                     |
| Activity question | `ACTIVITY_LINK_SECRET`, at least 32 characters                                                                                |
| Storage           | `DATABASE_PATH`                                                                                                               |
| Build             | `VERSION`, `COMMIT`, optional, set by the image from the deploy, never in `.env`                                              |

## Testing without Google

`pnpm app:fake` runs the app on fakes of Drive, the Mailer, the reply check and the membership service,
bound to `127.0.0.1:44110`, with `/_fake` for switching their answers. The suite uses the same
fakes. What only the real services can show is tried by hand, as
[real-drive-round-trip.md](real-drive-round-trip.md) lays out.
