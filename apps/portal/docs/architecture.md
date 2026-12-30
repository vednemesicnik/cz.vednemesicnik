# Architecture

How the portal is built and how it asks the other apps. What it does: [product.md](product.md);
what it protects and how: [security.md](security.md).

**Status: describes `portal-v1.0.0`**, drafted on 1 Dec 2026; the package, the sign-in, the groups, the panel, Settings, the overview and the links are built (#1499–#1501), and the dashboard's sources on Portál's side, with fake sources in the fake app (#1504), Publikace answering first in production (#1505), then Žádosti (#1567), Schůzky (#1568) and Úkoly (#1853), and Publikace what waits for editors-in-chief and proofreaders (#1573); the host serves the app on `portal.vednemesicnik.cz` (#1507); the guides, built by #1502, left for Dokumenty (#1546) and are parked in `apps/dokumenty` (#1547). What is settled is the shape: the stack, the sign-in, the contract with the sources and,
since 17 Dec 2026, the data model ([What it keeps](#what-it-keeps)).

## Context

```mermaid
flowchart LR
  P[Person on the domain] -- "browser; /manual without a session" --> PORTAL
  subgraph Fly["Fly app cz-vednemesicnik, one process"]
    PORTAL["Portal<br/>portal.vednemesicnik.cz"]
    PUB["Publikace"]
    ZADOSTI["Žádosti"]
    SCH["Schůzky"]
    UKO["Úkoly"]
  end
  subgraph Google["Google Workspace"]
    OAUTH["Google sign-in<br/>the portal's own Internal client"]
    GM["SCRIPT__Auth__Group_Membership"]
    SHEETS["Sheet scripts<br/>membership, editorial board"]
  end
  PORTAL --> OAUTH
  PORTAL -- "address, group, secret" --> GM
  PORTAL -- "signed query" --> PUB
  PORTAL -- "signed query" --> ZADOSTI
  PORTAL -- "signed query" --> SCH
  PORTAL -- "signed query" --> UKO
  PORTAL -- "signed query" --> SHEETS
  PORTAL -. "links" .-> PUB
  PORTAL -. "links" .-> ZADOSTI
```

## The stack and where it runs

As Žádosti ([../../zadosti/docs/architecture.md](../../zadosti/docs/architecture.md)):

- **Remix 3**, server rendering, Node 26, `node:sqlite`, the design system and components from
  `packages/ui`, the server code from `packages/server-kit`;
- `createPortal(environment, { reportError })` in `app/portal.server.ts`, the whole app as
  `{ fetch, close }`; it owns no process and refuses a misconfiguration before anything is opened;
- `APP_ORIGIN`, where the app is reached, required in production and `http://localhost:44400`
  outside it; `server.ts` serves the app alone on that port, and the fake app on
  `127.0.0.1:44410`;
- semver versions, `portal-v1.0.0` first.
- **Production**: `portal.vednemesicnik.cz`, one more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the web, Publikace, Žádosti, Schůzky and Úkoly
  (`docs/_deploy-to-fly.md` § Portál):
  - its variables are `PORTAL_<name>`, handed over without the prefix by the host's one rule for
    every app (`server/app-environment.ts`), with the host's own `NODE_ENV`; on Fly anything but
    `production` is refused;
  - only its start fails alone: a refused configuration leaves its host answering 503, and the
    other apps keep serving;
  - its errors reach Sentry through the host's `reportError` (`server/report-app-error.ts`),
    tagged `app: portal`; `app/host-contract.test.ts` holds `createPortal` to the shape the host
    loads;
  - the image knows which version it runs: the deploy bakes in the tag Portál's merge gets, or its
    newest one, as `PORTAL_VERSION`, beside the short commit as `PORTAL_COMMIT`, which the panel's
    foot shows and every error sent to Sentry carries;
  - its database is `/data/portal.sqlite`, beside the others, and the host's backup copies it too;
  - its DNS record is not proxied by Cloudflare, as every app's is, so that Fly holds its
    certificate and another app's server or a script can reach it.

## Sign-in and groups

- **Google sign-in with the portal's own Internal OAuth client**, the mechanism from
  `packages/server-kit` (moved there by Žádosti's #1177): code flow with `state` and PKCE,
  `email_verified`, `hd` equal to `AUTHORIZED_DOMAIN`. Every account on the domain may sign in.
- **No sign-in shared across the subdomains.** A session cookie on `.vednemesicnik.cz` would reach
  the web and every app; each app keeps its own client and session, so a leak of one does not
  touch another. Moving to an app the portal links to signs in through Google without a click
  while the browser holds one Google session on the domain; otherwise it is one choice of
  account. Each app still checks the account itself
  ([security.md](security.md#signing-in)).
- **Groups through `SCRIPT__Auth__Group_Membership`**, as Publikace and Schůzky ask it: which of
  the groups listed in Settings (`vsichni@`, `sefredaktorstvo@` today) the account is in. The
  answers are kept in the process, a settled one for 10 minutes and a service that did not answer
  for 1, so a person who leaves a group, or whose section gets another group, sees the change
  within 10 minutes rather than at the next sign-in ([security.md](security.md#who-sees-what)).
- **A page waits for the service only when it finds no answer, or one more than 10 minutes old**,
  about 1.5 s: from 5 minutes on a settled answer is asked again in the background, so whoever keeps working never
  waits for one. A group the script does not answer about, or does not know, is waited for again
  after its minute. Every page change says when it waits or fails, by the islands of `packages/ui`
  (log 0178): after 300 ms a line runs along the window's top, and one that gets no answer is a
  toast, or a Callout in the dialog that stands over the page.

## Sources

**The portal never reads another app's database or sheet** (decided 1 Dec 2026). Reading it
directly would tie the portal to the other app's schema, copy its derived states (Žádosti's request
is _Čeká_ by its timestamps) and duplicate its rules of who may see what. Each source answers one
question instead:

```
POST <source>/api/v1/portal/waiting        HMAC envelope, the estate's
{ "email": "jana.novakova@vednemesicnik.test" }
→ { "cards": [ { "kind": "requests", "count": 2, "oldestAt": "2026-11-28T09:14:00Z", "href": "https://…" } ] }
```

- **A source is configured, not coded.** It is on when `SOURCE_URL_<SOURCE>` and
  `SOURCE_SECRET_<SOURCE>` are set (`PORTAL_…` in production), its name lower-case letters and
  digits; without a secret it is off, and a secret without a URL, a secret under 32 characters or
  a URL that is not `https:` in production refuses the deployment. What its cards are called,
  their group, its place in the dashboard's fixed order and whether it is slow are a catalogue in
  code (`app/sources/catalogue.ts`), since the words go through the copywriter and the schema
  accepts only a kind the source is known to give; a source joins it in the issue that makes it
  answer. A kind may carry its own words for its due day where the general ones would read wrong
  (Schůzky's last day of voting), a foot of its own for an answer with no day and no time (Úkoly's
  tasks without a deadline, and whose boards its free tasks are on), and its own first line where the source's would not be true of
  what it counts (Publikace's progress card names the issue in progress, its waiting cards count
  across every open issue). Outside production `http:` is allowed, so a source can be an app run apart on the same
  computer, as the fake pair is.

- **An app of the host is asked at its public address** (decided 18 Dec 2026, log 0170), as
  Schůzky asks Žádosti: `https://publikace.vednemesicnik.cz`, `https://zadosti.vednemesicnik.cz`,
  `https://schuzky.vednemesicnik.cz` and `https://ukoly.vednemesicnik.cz`, set in the image, with the
  plain `fetch`. The call leaves the Fly machine and comes back to it through Fly's edge, never through
  Cloudflare: every app's DNS record is DNS only. The URL is the one a card's link leads to, so
  the link is checked against the origin it really has.

- **Signed with a secret per source** (`PORTAL_SOURCE_SECRET_<SOURCE>` on the portal's side, the
  portal's own secret on the source's side), the envelope Žádosti's status API uses: HMAC-SHA256 over
  the timestamp and the payload, a window of minutes.
- **The source applies its own rules** to the address and answers an empty list for anybody it
  would show nothing.
- **Counts, a time and a link, never names or contents**, so no personal data of an applicant or a
  donor reaches the portal.
- **Short timeouts and a cache: the last answer.** The last answer of each source for each
  address is kept, and an answer younger than the source's freshness (30 seconds for an app, 5
  minutes for a sheet) is shown without asking. Otherwise the source is asked, once for any
  number of pages at the same time, with a hard timeout of 10 seconds: the page waits half a
  second at most for an app of the host and never for an Apps Script source, and an answer
  that comes later is kept for the next view, which meanwhile shows the last answer with when it
  was taken. A source that fails shows as unavailable on its card, where its last answer for that
  address put it; with no earlier answer, nothing shows. A source that did not answer or refused
  the call is not asked for a minute; an answer outside the contract fails that address alone. An
  empty list deletes the kept answer, and is remembered in the process while it is fresh, so a
  person nothing waits for does not make every view ask. A redirect counts as a refusal.
- A progress card (Publikace's issue) uses the same endpoint with its own `kind`, and carries
  `total`, of how many (`9 z 14`), an integer from 0 to 9 999 and at least `count`. One without a
  `total` (Úkoly's free tasks) is a plain count: no bar, and as narrow as the waiting cards.
- A card may carry `dueOn`, the nearest deadline as a day, in place of or beside `oldestAt`, for
  a source whose items have one (Úkoly; Schůzky's nearest last day of voting).

## What it keeps

The portal's own database holds only what is its own: sessions, Settings (administrators, which
group opens which section), the links, and the last
answer of each source for each address (kind, count, time and link, no names), so a source that
fails keeps its card in place as unavailable ([product.md](product.md) decision 14). The media
partnerships and the events stay on Google Drive and are only linked; the tasks are
[Úkoly](../../ukoly/docs/architecture.md)'s, asked as a source.

Settled on 17 Dec 2026 (#1498). States are derived from timestamps and nullable references, never
stored as enums, as in Žádosti and Úkoly.

Every row with an `id` but a session's is keyed by a CUID the app makes (`newRowId()`) and every reference to one
is text, as the
server kit's [docs/migrations.md](../../../packages/server-kit/docs/migrations.md) § Writing the
SQL says for every Remix app; the order of writing is `rowid`, never the ID (#1537). The
migrations are the schema's one source: `app/data/schema.generated.ts` describes the tables and
their rows to the code and is written from them, and a test fails while it differs.

```mermaid
erDiagram
  SECTION ||--o{ LINK : holds
  PERSON ||--o{ LINK : "changed last"
  PERSON ||--o{ SETTINGS_CHANGE : made

  SECTION {
    text id PK "a CUID"
    text name "Šéfredaktorstvo; unique"
    text group_email "sefredaktorstvo@…; unique, changeable"
    int position "order on the dashboard"
    int keeps_content "1 for the one section whose members keep the links (Členstvo spolku)"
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
    text updated_by FK "a person"
    instant updated_at
    instant removed_at "set by Odebrat, cleared by Vrátit"
  }
  SOURCE_ANSWER {
    text email PK "the address asked for"
    text source PK "publikace, zadosti, …"
    text cards "JSON as validated: kind, count, oldestAt or dueOn, total, href"
    instant received_at
  }
  PERSON {
    text id PK "a CUID; how a link and a change of Settings name them"
    text email "unique"
    text display_name "from Google at each sign-in"
    instant first_seen_at
  }
  ADMINISTRATOR {
    text id PK "a CUID; names the row in an address, so no address reaches a URL or the log"
    text email "unique"
    text added_by "email; null for the first, from INITIAL_ADMIN_EMAIL"
    instant added_at
  }
  SETTINGS_CHANGE {
    text id PK "a CUID"
    instant at
    text person_id FK "who made it"
    text field "administrator, keeper-section, section-order, or a section's ID with -name or -group"
    text old_value "null: there was none"
    text new_value "null: there is none any more"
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
  changing it in Settings keeps the section with its links (`20b`). Exactly one
  section may carry `keeps_content`, held by a partial unique index: its group's members are the
  _members of the association_ who keep the links (product decision 8). An
  administrator sets it with a checkbox in the section's dialog (`20b`), which moves it from the
  section that had it; nothing marks a section by itself, Settings warns while none is marked
  (`20c`), and the marked section cannot be removed (product decision 20). A section with a link
  cannot be removed (`20a`).
- **_Pro všechny_ is no row.** A link with no section is for everybody.
- **The order** is a plain `position`, rewritten for the few rows of one section when a link
  is moved (`15c`), and for the sections when an administrator moves one in Settings (`20a`); links
  and sections are few. Both are moved by _Výš_ and _Níž_ or dragged by a grip, in the packages'
  order mode (`ordering-items/` in `packages/ui`, `order.server.ts` in `packages/server-kit`), and
  each move is saved at once. _Pro všechny_ is no row and stays last.
- **A removed link** keeps its row with `removed_at`, so _Vrátit_ in the toast clears it; it is
  deleted the next night, once the day it was removed on is over in Prague.
- **A save carries the `version` it was made on.** A link's edit and removal are one statement
  with `WHERE version = ?`, and a move carries the section's order as the person saw it: when the
  link or the order changed meanwhile, nothing is written and the page shows the links as they are
  now (product decision 12). A section's move in Settings carries the sections' order the same
  way. The link's own `updated_by` and `updated_at` say who changed it last.
- **The last answer of a source** is one row per address and source, replaced by each answer
  that passes the schema and deleted when the source answers an empty list. It serves both as
  the cache of minutes for a slow source and as the card shown while the source does not answer
  (product decision 14). Only the validated fields are stored: never a name, a title or a field
  the schema does not know.
- **A person is a row made at their first sign-in**, one for each address, with the latest name
  from Google. A link and a change of Settings name the row. The administrators, the sessions and the sources' answers name
  the address, since an administrator is added before they ever sign in. A session whose person has
  no row is a session of nobody.
- **A change of Settings is a row of `settings_changes`** (`packages/server-kit/settings-changes/`), one
  for each value, kept for good. `app/domain/settings-fields.ts` names the fields. A section's name
  stands under it from its adding to its removal, so an added section is a name and a group that were
  not there before, and a removed one a name that is there no more; a row about its group calls the
  section by the name it had after that save, which its later rows tell even then. The mark
  `keeps_content` is one value, the name of the section that has it, so its move is one row and
  renaming that section none. The order is the names in JSON before and after a move, since a name may
  hold any character, and the page works out from them what moved.

### Background work

All in the app's process, every night:

| Work             | Does                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Retention        | deletes source answers older than 30 days, links removed before today (Prague's day)                                   |
| Expired sessions | deletes them                                                                                                           |
| People           | deletes a person no link, change of Settings, session or list of administrators (who each is and who added them) names |
