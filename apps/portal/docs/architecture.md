# Architecture

How the portal is built and how it asks the other apps. What it does: [product.md](product.md);
what it protects and how: [security.md](security.md).

**Status: draft of 1 Dec 2026**; the package, the sign-in, the groups, the panel, Settings, the overview, the links and the guides are built (#1499–#1502). What is settled is the shape: the stack, the sign-in, the contract with the sources and,
since 17 Dec 2026, the data model ([What it keeps](#what-it-keeps)).

## Context

```mermaid
flowchart LR
  P[Person on the domain] -- browser --> PORTAL
  subgraph Fly["Fly app cz-vednemesicnik, one process"]
    PORTAL["Portal<br/>portal.vednemesicnik.cz"]
    PUB["Publikace"]
    UCTY["Účty"]
    SCH["Schůzky"]
  end
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in<br/>the portal's own Internal client"]
    GM["SCRIPT__Auth__Group_Membership"]
    SHEETS["Sheet scripts<br/>membership, editorial board, donations"]
  end
  PORTAL --> OAUTH
  PORTAL -- signed --> GM
  PORTAL -- "signed query" --> PUB
  PORTAL -- "signed query" --> UCTY
  PORTAL -- "signed query" --> SCH
  PORTAL -- "signed query" --> SHEETS
  PORTAL -. "links" .-> PUB
  PORTAL -. "links" .-> UCTY
```

## The stack and where it runs

As Účty ([../../ucty/docs/architecture.md](../../ucty/docs/architecture.md)):

- **Remix 3**, server rendering, Node 26, `node:sqlite`, the design system and components from
  `packages/ui`, the server code from `packages/server-kit`;
- `createPortal(environment, { reportError })` behind the host on `portal.vednemesicnik.cz`, its
  variables `PORTAL_<name>`, its database `/data/portal.sqlite` beside the others;
- `APP_ORIGIN`, where the app is reached, required in production and `http://localhost:44400`
  outside it; `server.ts` serves the app alone on that port, and the fake app on
  `127.0.0.1:44410`;
- semver versions, `portal-v1.0.0` first, the whole app behind its release gate until then.

## Sign-in and groups

- **Google sign-in with the portal's own Internal OAuth client**, the mechanism from
  `packages/server-kit` (moved there by Účty's #1177): code flow with `state` and PKCE,
  `email_verified`, `hd` equal to `AUTHORIZED_DOMAIN`. Every account on the domain may sign in.
- **No sign-in shared across the subdomains.** A session cookie on `.vednemesicnik.cz` would reach
  the web and every app; each app keeps its own client and session, so a leak of one does not
  touch another. Signing in to an app the portal links to is one choice of account while the
  Google session lasts.
- **Groups through `SCRIPT__Auth__Group_Membership`**, as Publikace and Schůzky ask it: which of
  the groups listed in Settings (`vsichni@`, `sefredaktorstvo@` today) the account is in. The
  answers are kept in the process, a settled one for 10 minutes and a service that did not answer
  for 1, so a person who leaves a group, or whose section gets another group, sees the change
  within 10 minutes rather than at the next sign-in ([security.md](security.md#who-sees-what)).

## Shared guides

The one part of the portal that answers without a session. A shared guide has an address of its
own, readable by anybody who has it; every other path needs the session.

- **Read only**: the public path renders a guide and nothing else: no form, no dashboard, no list
  of the other guides. Writing a guide needs the session of a member of the association.
- **Not indexed**: the public path answers with `X-Robots-Tag: noindex` and the page carries
  `<meta name="robots" content="noindex">`, so a shared guide reaches only those it was sent to.
- **No session on it**: no session middleware runs on `/shared/`, so it reads and sets no
  cookie; it answers `Cache-Control: no-store`, `Referrer-Policy: same-origin` and a CSP without
  script. Every miss is the same 404. The whole of it is in
  [security.md § The shared path](security.md#the-shared-path).
- **The old address keeps working**: the host answers `dokumenty.vednemesicnik.cz` with a
  permanent redirect to the shared guides, so links sent out while the guides were on GitBook
  still open. GitBook's site and its DNS record go once the redirect stands.

## Sources

**The portal never reads another app's database or sheet** (decided 1 Dec 2026). Reading it
directly would tie the portal to the other app's schema, copy its derived states (Účty's request
is _Čeká_ by its timestamps) and duplicate its rules of who may see what. Each source answers one
question instead:

```
POST <source>/api/v1/portal/waiting        HMAC envelope, the estate's
{ "email": "jana.novakova@vednemesicnik.test" }
→ { "cards": [ { "kind": "requests", "count": 2, "oldestAt": "2026-11-28T09:14:00Z", "href": "https://…" } ] }
```

- **Signed with a secret per source** (`PORTAL_SOURCE_SECRET_<SOURCE>` on the portal's side, the
  portal's own secret on the source's side), the envelope Účty's status API uses: HMAC-SHA256 over
  the timestamp and the payload, a window of minutes.
- **The source applies its own rules** to the address and answers an empty list for anybody it
  would show nothing.
- **Counts, a time and a link, never names or contents**, so no personal data of an applicant or a
  donor reaches the portal.
- **Short timeouts and a cache.** An app in the process answers in milliseconds; an Apps Script
  source can take seconds, so its answer is cached for minutes and the dashboard renders without
  waiting for it. A source that fails shows as unavailable on its card, where its last answer
  for that address put it; with no earlier answer, nothing shows.
- A progress card (Publikace's issue) uses the same endpoint with its own `kind`.
- A card may carry `dueOn`, the nearest deadline as a day, in place of or beside `oldestAt`, for
  a source whose items have one (Úkoly).

## What it keeps

The portal's own database holds only what is its own: sessions, Settings (administrators, which
group opens which section), the links, the guides with who changed them and when, and the last
answer of each source for each address (kind, count, time and link, no names), so a source that
fails keeps its card in place as unavailable ([product.md](product.md) decision 14). The media
partnerships and the events stay on Google Drive and are only linked; the tasks are
[Úkoly](../../ukoly/docs/architecture.md)'s, asked as a source.

Settled on 17 Dec 2026 (#1498). States are derived from timestamps and nullable references, never
stored as enums, as in Účty and Úkoly.

Every row with an `id` but a session's is keyed by a CUID the app makes (`newRowId()`) and every reference to one
is text, as the
server kit's [docs/migrations.md](../../../packages/server-kit/docs/migrations.md) § Writing the
SQL says for every Remix app; the order of writing is `rowid`, never the ID (#1537).

```mermaid
erDiagram
  SECTION ||--o{ LINK : holds
  SECTION ||--o{ GUIDE : holds
  GUIDE ||--o{ GUIDE_EVENT : history
  PERSON ||--o{ GUIDE_EVENT : acted

  SECTION {
    text id PK "a CUID"
    text name "Redakce; unique"
    text group_email "sefredaktorstvo@…; unique, changeable"
    int position "order on the dashboard"
    int keeps_content "1 for the one section whose members keep guides and links (Spolek)"
    instant created_at
  }
  LINK {
    text id PK "a CUID"
    text section_id FK "null: Pro všechny"
    text label "at most 80"
    text url "https only, at most 2 000"
    text description "optional, at most 160"
    int position "order within its section"
    int version "raised by every save, removal and restore"
    text updated_by FK "email"
    instant updated_at
    instant removed_at "set by Odebrat, cleared by Vrátit"
  }
  GUIDE {
    text id PK "a CUID"
    text key "korektoruv-tahak; unique, at most 60, never changed"
    text title "at most 120"
    text body "Markdown, at most 40 000"
    text section_id FK "null: shared at /shared/{key}"
    int version "raised by every save"
    instant created_at
    text updated_by FK "email"
    instant updated_at
  }
  GUIDE_EVENT {
    text id PK "a CUID"
    text guide_id FK "ON DELETE CASCADE"
    text kind "created, imported, edited, shared, unshared, moved"
    text actor_email FK
    instant at
  }
  SOURCE_ANSWER {
    text email PK "the address asked for"
    text source PK "publikace, ucty, …"
    text cards "JSON as validated: kind, count, oldestAt or dueOn, href"
    instant received_at
  }
  PERSON {
    text email PK
    text display_name "from Google at each sign-in"
    instant last_seen_at
  }
  ADMINISTRATOR {
    text id PK "a CUID; names the row in an address, so no address reaches a URL or the log"
    text email "unique"
    text added_by "email; null for the first, from INITIAL_ADMIN_EMAIL"
    instant added_at
  }
  SESSION {
    text id PK "the kit's table, log 0104"
    text email
    instant expires_at "7 days from sign-in, fixed"
  }
```

`SESSION` is the kit's `sessions` table as every Remix app keeps it (log 0104); `ADMINISTRATOR`
is as in Úkoly, and the last one cannot be removed.

- **A section is a group's.** One group has at most one section (`group_email` unique), and
  changing it in Settings keeps the section with its links and guides (`20b`). Exactly one
  section may carry `keeps_content`, held by a partial unique index: its group's members are the
  _members of the association_ who keep the guides and the links (product decision 8). An
  administrator sets it with a checkbox in the section's dialog (`20b`), which moves it from the
  section that had it; nothing marks a section by itself, Settings warns while none is marked
  (`20c`), and the marked section cannot be removed (product decision 20). A section with a link or
  a guide cannot be removed (`20a`).
- **_Pro všechny_ is no row.** A link with no section is for everybody; a guide with no section
  is shared, so _shared_ is `section_id IS NULL` and nothing else. There is no guide for every
  signed-in person that is not also public (`13a`: a section's group, or _Kdokoli s odkazem_).
- **The order** is a plain `position`, rewritten for the few rows of one section when a link
  moves up or down (`15c`); links and sections are few.
- **A removed link** keeps its row with `removed_at`, so _Vrátit_ in the toast clears it; it is
  deleted the next night, once the day it was removed on is over in Prague.
- **A save carries the `version` it was made on.** The update is one statement with
  `WHERE version = ?`; no row changed means somebody saved first, and the page shows the guide as
  it is now beside the unsaved text (product decision 12, `13c`). Every save writes a
  `GUIDE_EVENT` in the same transaction: `edited` when the title or the text changed, and
  `shared`, `unshared` or `moved` when the section did; a save that changes nothing writes
  nothing, and `imported` marks a guide brought from GitBook (#1506). The person's unsaved text
  comes back with the refused form only: nothing of it is stored. A link's edit
  and removal carry its `version` the same way, and a move carries the section's order as the
  person saw it: when the link or the order changed meanwhile, nothing is written and the page
  shows the links as they are now.
- **The history keeps no text**: who, when and what kind (`12b`). The guide's own `updated_by`
  and `updated_at` say who changed it last, so the page and the list need no event.
- **Deleting a guide** deletes its row and, by the cascade, its events, in one transaction
  (product decision 13). No tombstone remains, and a key is free again: a new guide under it
  answers at `/shared/{key}` only if it is shared itself, which makes it public by definition
  ([security.md](security.md#the-shared-path)).
- **The last answer of a source** is one row per address and source, replaced by each answer
  that passes the schema and deleted when the source answers an empty list. It serves both as
  the cache of minutes for a slow source and as the card shown while the source does not answer
  (product decision 14). Only the validated fields are stored: never a name, a title or a field
  the schema does not know.
- **People are rows by address.** Links, guides and events name the address; the name shown is
  the latest from Google.

### Background work

All in the app's process, every night:

| Work             | Does                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- |
| Retention        | deletes guide events older than 3 years, source answers older than 30 days, links removed before today (Prague's day) |
| Expired sessions | deletes them                                                                                                          |
| People           | deletes a person no link, guide, event, administrator or session names                                                |
