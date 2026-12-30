# Security and privacy

What the portal protects, from whom, and how. Read it with [architecture.md](architecture.md),
whose § What it keeps is the data model this document names.

**Status: describes `portal-v1.0.0`**, drafted on 17 Dec 2026; the package, the sign-in, the groups, the panel, Settings, the overview and the links are built (#1499–#1501); the guides, built by #1502, left for Dokumenty (#1546) and are parked with their security design in `apps/dokumenty` (#1547). Where the portal does what Publikace, Žádosti or
Úkoly does, the control is theirs ([../../publikace/docs/security.md](../../publikace/docs/security.md),
[../../zadosti/docs/security.md](../../zadosti/docs/security.md),
[../../ukoly/docs/security.md](../../ukoly/docs/security.md)) and is only named here. **No path but the sign-in and the manual at `/manual` answers without a session**, and nothing a
member writes becomes markup: a link's label and description are text, rendered through JSX.

## What is worth protecting

| Asset                                                                                             | Why it matters                                                                       | Where it lives                                                 |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| The links                                                                                         | a link to a Drive folder or a tool tells where the association keeps things          | `links`                                                        |
| Sessions, administrators, the sections' groups                                                    | decide who reads and changes every section, and who keeps the links                  | `sessions`, `administrators`, `sections`                       |
| The changes of Settings                                                                           | who could see a section and who could keep the links when, and who let them          | `settings_changes`                                             |
| The sources' last answers                                                                         | how many things wait for one person in another app: little, but about a named person | `source_answers`                                               |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET`, `SOURCE_SECRET_<SOURCE>` | forge a session, ask about group membership, ask a source what waits for any address | `.env` locally, `fly secrets` as `PORTAL_<name>` in production |

What the app does **not** hold is part of the design: no Google token, no password, no right in
Workspace, no mail it could send, and no name, title or content from a source. A source answers
counts, a time and a link.

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    MEM["Person on the domain<br/>session cookie"]
  end
  subgraph Host["Fly.io machine, one process"]
    HOST["The host<br/>routes by Host"]
    APP["Portál<br/>createPortal(environment)"]
    DB[("SQLite<br/>on the volume")]
    PUB["Publikace and the other apps<br/>as sources"]
  end
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    GM["Group-membership script"]
    SHEETS["Sheet scripts<br/>as sources"]
  end
  MEM -- "session cookie, CSRF; /sign-in, /manual without one" --> HOST
  HOST -- "portal.vednemesicnik.cz" --> APP
  APP --> DB
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
  APP -- "HMAC envelope, a secret per source" --> PUB
  APP -- "HMAC envelope, a secret per source" --> SHEETS
```

The portal is the **caller** of every source, never a source itself: nothing outside it asks the
portal anything except a person in a browser.

## Threats and controls

### Signing in

As Úkoly: Google's code flow with `state` and PKCE (S256), userinfo over the back channel,
`email_verified` and `hd` equal to `AUTHORIZED_DOMAIN`, the portal's own Internal OAuth client. A
session lasts 7 days from sign-in, fixed, in the kit's `sessions`; the cookie is `HttpOnly`,
`SameSite=Lax`, `Secure`, host-only on `portal.vednemesicnik.cz` (never `.vednemesicnik.cz`); the
id is rotated at sign-in and sign-out, and sign-out is a `POST`. The domain is enough to sign in
and gives nothing: what a person sees comes from their groups.

**Silent sign-in.** A request that needs a sign-in and has none goes to Google first with
`prompt=none` and `hd`, through the same client and the same checks: while the browser holds one
Google session on the domain, the person is let in after a redirect. The request that finds the
sign-in expired goes to the sign-in screen with that message, and only a later one may sign in
silently. None is made in the 7 days after a sign-out here, until a sign-in by choice, and at most
one in 10 minutes; both are kept by one signed `HttpOnly` cookie, `portal_choose_account`. Every
other answer, Google's or the app's own refusal, ends on the sign-in screen without a message, and
an answer other than Google's four that only ask for a choice writes a log line.

### Who sees what

- **Groups through the group-membership script**, as Úkoly asks it: every section's group, in
  parallel, fail-closed; a settled answer is kept 10 minutes from when it was asked, and asked
  again in the background from 5 on; a service that did not answer is kept 1 minute, never in place
  of a settled answer that still holds, and _Zkusit znovu_ asks again at most every 10 seconds. A section shows only when its
  group answered _member_; for the groups the script did not answer the overview says the check
  failed, and nobody is signed out (product decision 15). The sources' cards and the links for
  everybody still show, since they need no group.
- **A link is found within what the person may keep**: its edit, move and remove paths answer
  404 for a link of a section they may not keep, the same as for a link that does not exist, so
  its existence leaks nothing; its _Vrátit_ answers as for a link already deleted (_Odkaz už
  vrátit nejde._), whether it exists or not.
- **Administrators keep Settings only** (product decision 8): the sections, their groups and the
  administrators. Being an administrator opens no section and edits no link. Their list
  is read on every request; the last cannot be removed.
- **`/manual` is open to anybody**: a static page with screenshots of fictional data, served above
  the session, so it sets no cookie and reads nothing from the database. It answers `noindex`, so a search
  engine leaves it out.
- **The group addresses are not secret, the groups' members are.** The portal never lists a
  group's members; it only asks whether one address is in it.

### Who may change what

- **A member of the association keeps the links of the sections whose groups they are in, plus
  the links for everybody** (product decision 8). _Member of the association_ means a member of
  the group of the one section marked `keeps_content` (Členstvo spolku, today the group
  `vsichni@`). So a link of a section is changed by a person in **both** that section's group and
  the marked section's group; a link for everybody by anybody in the marked section's group. A
  person who cannot read a section cannot change it, and the rule is checked on the server inside
  the transaction that makes the change, not only by hiding a button.
- **A move needs the right at both ends.** Moving a link to another section is allowed only to a
  person who may change it where it is and where it goes, so nobody pushes one into a section
  they cannot read.
- **Every change of Settings is recorded** in `settings_changes`: a section added, renamed, given another
  group or removed, the mark `keeps_content` moved to another section, the sections put in another order,
  an administrator added or removed, with the old and the new value, who and when, in the transaction of
  the change itself. A refused change and a save that changes nothing leave no row. An administrator reads
  it at `/settings/changes`, anybody else gets 404, and nothing in the app deletes it, so it outlives the
  section. A section older than the record has its group in it only once somebody changed it: its removal
  records the name alone. The first administrator from `INITIAL_ADMIN_EMAIL`, whom nobody adds by hand, is not in it. A
  change of a link is not either: the link says who changed it last.
- **A save never silently overwrites another's** (product decision 12): a link's edit and
  removal carry its `version`, and the update is one statement with `WHERE version = ?`; its move
  carries the order the person saw, as a section's move in Settings carries the sections' order. A
  change made meanwhile, or a right lost meanwhile, writes nothing.
- **CSRF**: `Origin` against `APP_ORIGIN` and a token in the session, on every form.

### The links

- **`https://` only** (`15b`), checked on the server; `javascript:`, `data:` and plain `http://`
  are refused. A label is at most 80 characters, and every text is rendered through JSX.
- **Every page sets `Referrer-Policy: same-origin`**, so a linked site never learns a portal
  page's address. A link to Google Drive shares nothing: Drive decides who opens it, and the
  form says so.

### The sources

- **A secret per source** (`PORTAL_SOURCE_SECRET_<SOURCE>`): the portal signs each request with
  the envelope Žádosti's status API checks (HMAC-SHA256 over the timestamp and the payload, a window
  of 5 minutes). A leaked secret lets its holder ask that one source what waits for any address:
  counts, a time and a link. It opens no other source and nothing in the portal.
- **The source decides**, by its own rules, what waits for the address; the portal sends only the
  signed-in person's address, never another.
- **An answer is read under a strict schema**, from the source's configured URL over HTTPS (the
  deployment refuses any other in production), with a short timeout, no redirect followed and at
  most 16 KiB of body:
  - at most 10 cards;
  - each card a `kind` that source is known to give, a `count` that is an integer from 0 to
    9 999, an `oldestAt` instant or a `dueOn` day, on a progress kind a `total` from `count` to
    9 999, and an `href` on that source's own configured origin, without credentials;
  - **anything more is dropped**: an unknown field is never stored or shown, a card that fails
    the schema is left out and reported to Sentry with the source and the field (never the
    address), and an answer that is not JSON, too large or late counts as no answer. So a source
    that answers a name, a title or a link elsewhere puts none of it on a page.
- **The answer is kept as the last answer** for that address and source (product decision 14),
  only in its validated form, and it is what the card shows while the source does not answer.
- **The answer is not signed**: the portal asked a configured URL over HTTPS, an app of the host
  at its own public address and certificate ([architecture.md](architecture.md#sources),
  log 0170).
- **The fake sources run outside production only.** The suite and the fake app hand `createPortal`
  their own catalogue and the way to reach them, and production refuses both.

### The group-membership script

As Úkoly: the address, one group and the script's secret in the body over HTTPS. The script answers
about any group of the domain and keeps no list of them, so the secret is the only gate. Whoever
holds a leaked one can ask whether an address is in a group, one address and one group at a time, and
learns the group's name and a member's name; it lists no groups and no members and changes nothing.
The remedy is a new secret in the script and in every app that calls it. Saving a section whose group
is not on the domain is refused, and a group deleted later is flagged on its row in Settings (`20d`),
since such a section opens to nobody.

### Startup and configuration

As Publikace: production is the default and never falls back, `createPortal` refuses to start
without a required variable, the fake app binds only to `127.0.0.1`, `.env` is never opened by
tools or agents, and the repository holds only fictional data on the `.test` domains.

Portál reads no form over 64 KiB (`readForm()` of the server kit,
`FORM_MAX_SIZE` in `app/router.ts`): its largest
form, a link of an address of 2 000 characters, a label of 80 and a description of 160, takes far
less URL-encoded, and a request over the limit is answered 413 before anything reads it. Portál
takes no uploads.

## Accepted risks

- **Every member who keeps a section may change or remove any of its links.** A volunteer group
  without a coordinator; a link names who changed it last, and a removed link is restored from the
  toast (`15c`).
- **A person sees a section for up to 10 minutes after leaving its group**, as in Publikace and
  Úkoly.
- **The web's process holds the portal's secrets**, as it holds the other apps' (log 0084). The
  portal adds little to that reach: no Google token and no mail.
- **What members write is theirs to keep sensible.** The portal caps sizes and lets no markup
  through; it cannot stop a member putting a sensitive address into a link their group then
  reads.

## Personal data

| Data                                                                                                                                   | Whose                             | Why it is kept                                                               | Kept until                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Address and Google name                                                                                                                | people on the domain              | who changed a link, who administers and who added them, who changed Settings | while a link, a change of Settings, the list of administrators (who each is and who added them) or a session names them |
| Changes of Settings: a section's name and group, which one has the mark, the order, an administrator's address, old and new, who, when | administrators, former ones too   | who could see, keep and administer what when                                 | for good                                                                                                                |
| The sources' last answers                                                                                                              | anybody a source has answered for | an unavailable source keeps its card (decision 14)                           | 30 days after it arrived, or until the source answers an empty list                                                     |
| Sessions                                                                                                                               | anyone who signed in              | sign-in                                                                      | deleted after they expire                                                                                               |
| Logs                                                                                                                                   | operations                        | errors and changes                                                           | 30 days, no session ids, addresses masked                                                                               |

The association is the controller; the people whose data it is are on its domain and
work with it. No separate privacy page.
