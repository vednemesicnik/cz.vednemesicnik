# Security and privacy

What Publikace protects, from whom, and how. Read it with [architecture.md](architecture.md).
The findings of the review that are not fixed yet are in
[review-2026-11-24.md](review-2026-11-24.md), each with an ID such as `S-01`.

## What is worth protecting

| Asset                                                                                                              | Why it matters                                                                                                                                                                                  | Where it lives                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Refresh token of `publikace.app@`                                                                                  | full `drive` scope: it reads, writes and bins everything on _Publikace_ and in the account's own _Můj disk_                                                                                     | `drive_account`, AES-256-GCM under `DRIVE_TOKEN_KEY`; the access token made from it is kept in memory only, until five minutes before it expires |
| `DRIVE_TOKEN_KEY`, `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_MAIL_SEND_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET` | decrypt the token, forge a session, send mail as `publikace@`, ask about group membership                                                                                                       | `.env` locally, `fly secrets` as `PUBLIKACE_<name>` in production; never in the repository                                                       |
| Sessions                                                                                                           | each one is a signed-in editor-in-chief or proofreader                                                                                                                                          | `sessions` table; cookie with a signed id                                                                                                        |
| The access list and the proofreaders' address                                                                      | decide who signs in and who is an administrator                                                                                                                                                 | `access_accounts`, `access_groups`, `proofreaders`                                                                                               |
| The changes of Settings                                                                                            | who had access and who administered when, and who let them                                                                                                                                      | `settings_changes`                                                                                                                               |
| Link keys                                                                                                          | each one creates articles, uploads files and starts e-mails from `publikace@`                                                                                                                   | `links.key`                                                                                                                                      |
| Personal data: names and addresses of authors and providers, reply texts, editors' names                           | people outside the newsroom, under GDPR                                                                                                                                                         | the database, every Evidence, the licence PDFs, Gmail                                                                                            |
| The newsroom roster: names, addresses, roles and who is outside the newsroom                                       | people of the newsroom, past ones included, under GDPR                                                                                                                                          | `roster_people`, `roster_emails`, `roster_person_roles`, `roster_enrolments`, `roster_dismissals`, `activity_rounds`, `activity_notices`         |
| Proof of consent                                                                                                   | the legal record of a licence                                                                                                                                                                   | the archived Gmail conversation in `Licence`; the licence PDF and its SHA-256 quoted in the request                                              |
| The API                                                                                                            | it answers who is on the roster and what waits for a person, and writes accepted enrolments to the roster                                                                                       | `/api/v1/*`                                                                                                                                      |
| The mail budget                                                                                                    | the Gmail quota of `publikace@`, which the jobs and the answers need too                                                                                                                        | `public_mail_log`, `PUBLIC_MAIL_PER_DAY`; the activity question sends 200 e-mails a run at most                                                  |
| `GAS_MAIL_REPLY_CHECK_SECRET`                                                                                      | read whole conversations of `publikace@` with a sender the caller names, under the subjects the checker allows; it can neither send nor delete                                                  | `.env` and `fly secrets` as above; the same value in that project's Script Properties                                                            |
| `SOURCE_SECRET_PORTAL`                                                                                             | ask whether an address is an editor-in-chief or a proofreader and what waits for them                                                                                                           | `.env` and `fly secrets` as above; the same value as Portál's `SOURCE_SECRET_PUBLIKACE`                                                          |
| `SOURCE_SECRET_WEB`                                                                                                | read who is on the roster, in which roles and who is outside the newsroom, without an address                                                                                                   | `.env` and `fly secrets` as above; the same value as the web's `ROSTER_SOURCE_SECRET`                                                            |
| `SOURCE_SECRET_ZADOSTI`                                                                                            | add a person, a role or an address to the roster and return somebody to the newsroom, which puts the name on the web; read the record of anybody whose name or address the caller already knows | `.env` and `fly secrets` as above; the same value as Žádosti's `ROSTER_SOURCE_SECRET`                                                            |
| `ACTIVITY_LINK_SECRET`                                                                                             | mark somebody who was asked as still in the newsroom, as outside it, or return them after a drop, given the ID of their round                                                                   | `.env` and `fly secrets` as above; the app alone signs and reads with it                                                                         |

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    ANON["Anyone"]
    LINK["Holder of a link key"]
    USER["Editor or proofreader<br/>with a session"]
  end
  subgraph Host["Fly.io machine, one process"]
    HOST["The host<br/>routes by Host"]
    APP["Publikace<br/>createPublikace(environment)"]
    WEB["The magazine's web"]
    PORTAL["Portál"]
    ZADOSTI["Žádosti"]
    DB[("SQLite<br/>on the volume")]
  end
  SENTRY["Sentry"]
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    API["Drive, Docs, Sheets"]
    MAIL["Mailer and reply check<br/>publikace@"]
    GM["Membership service"]
  end
  ANON -- "/sign-in, /manual only" --> HOST
  LINK -- "/l/{key}/…, no cookie, no CSRF" --> HOST
  USER -- "session cookie, CSRF" --> HOST
  PORTAL -- "HMAC envelope<br/>SOURCE_SECRET_PORTAL" --> HOST
  WEB -- "HMAC envelope<br/>SOURCE_SECRET_WEB" --> HOST
  ZADOSTI -- "HMAC envelope<br/>SOURCE_SECRET_ZADOSTI" --> HOST
  HOST -- "publikace.vednemesicnik.cz" --> APP
  HOST --> WEB
  HOST -. "errors, scrubbed" .-> SENTRY
  APP --> DB
  APP -- "code + PKCE, then userinfo" --> OAUTH
  APP -- "access token of publikace.app@" --> API
  APP -- "HMAC with a timestamp" --> MAIL
  APP -- "secret in the body" --> GM
  LINK -. "Doc and folder links:<br/>anyone with the link edits" .-> API
```

The dotted line is not the app's: Drive's link sharing lets anybody holding a Doc's or a folder's
link edit it. That is the product's decision ([product.md](product.md#rules-every-screen-follows)),
and it is why a link is never put where it would be read by more people than it is meant for.

## Threats and controls

### Signing in

- **Only Google, only the domain, only the listed.** The OAuth code flow carries `state` and PKCE
  (S256). The claims come from Google's userinfo over the back channel. The account must have
  `email_verified`, be on `AUTHORIZED_DOMAIN` and carry `hd` equal to it, and then be named in
  Přístup or be a member of a listed group (`app/auth/access.server.ts`). The domain alone is
  not enough: everybody in the newsroom has an account on it.
- **A session lasts 7 days from sign-in, fixed.** Activity does not extend it (`03` row 3). The
  cookie is `HttpOnly`, `SameSite=Lax` and `Secure` in production. The id is rotated at sign-in and
  sign-out, and sign-out is a `POST` (`03` row 38).
- **Silent sign-in.** A request that needs a sign-in and has none goes to Google first with
  `prompt=none` and `hd`, through the same client and the same checks: while the browser holds one
  Google session on the domain, the person is let in after a redirect. The request that finds the
  sign-in expired, or the access lost, goes to the sign-in screen with that message, and only a
  later one may sign in silently. None is made in the 7 days after a sign-out here, until a sign-in
  by choice, and at most one in 10 minutes; both are kept by one signed `HttpOnly` cookie,
  `publikace_choose_account`. Every other answer, Google's or the app's own refusal, ends on the
  sign-in screen without a message, and an answer other than Google's four that only ask for a
  choice writes a log line.
- **Roles are asked again every 10 minutes.** While somebody works, the next answer is asked in
  the background from five minutes on, so a page waits only after a pause; that answer is kept in
  the process, never written into the session from outside its request. An unreachable
  membership service denies the request without signing anybody out, and asks again after a
  minute. The administrator flag is read on every request. Removing a named account deletes its
  sessions in the same transaction. Removing a group or changing the proofreaders' address takes
  effect within 10 minutes; that is by design.
- **Who may change access.** Only an administrator, always a named account, re-checked inside the
  transaction. The last administrator cannot be removed or demoted. An address that is no group of
  the domain is refused as a group (`03` row 27).
- **Every change of Settings is recorded** in `settings_changes`: an account or a group added or
  removed, an administrator made or unmade, the proofreaders' address and the connected account, with
  the old and the new value, who and when, in the transaction of the change itself. Removing an
  administrator's account is two rows, the account and the administrator. A refused change and one that
  changes nothing leave no row. An administrator reads it at `/settings/changes`, anybody else gets
  403, and nothing in the app deletes it. Any editor-in-chief may connect the account, so the record
  names people who administer nothing. The first administrator from `INITIAL_ADMIN_EMAIL`, whom
  nobody adds by hand, is not in it, nor is what was set before the record began.

### Who sees what

- Every editor screen is behind `requireEditor()`, and `/` and `/proofreading` are behind
  `requireProofreading()`. A proofreader gets 403 in place (`10d`).
- An id in a path is looked up only within the issue named in the path, so changing it does not
  reach another issue's article or batch.
- On `/proofreading` a proofreader acts only on their own take. An editor-in-chief acts on any.
- The roster on `/newsroom` is for the editors-in-chief alone. The newsroom's roles, their order and
  taking a person off it are an administrator's, checked on the server as well as left out of the menu. The request log leaves out the query of
  every address under `/newsroom` and of the sign-in's pages, which carry it through the sign-in: a
  search is a name or an address (`app/middleware/request-log.server.ts`).
- _Kdo pokračuje_ (`/newsroom/activity`) shows the editors-in-chief whom the activity question waits for, who left
  or was dropped, and why somebody was not asked. Any of them may answer for a person that they go on, which
  only ends the round; the address names the round by its ID, never the person. Nothing keeps who did it.
- The proposals for the roster show the editors-in-chief the names and addresses of authors and
  providers, which they see in the issues already. A proposal's address in the path is the ID of a
  contribution; the e-mail address travels in the form's body only. A dismissal keeps no
  e-mail address in the session; adding the address to somebody keeps it there for the toast, until
  the next page. The panel's count is left out for a proofreader.
- `/manual` is open to anybody: a static page with screenshots of fictional data, served above the
  session, so it sets no cookie and reads nothing from the database. It answers `noindex`, so a search
  engine leaves it out.

### Links

- **A key is 12 characters of 62, drawn without bias from a CSPRNG**, about 71 bits. It carries no
  Drive ID and no name. An unknown key and a revoked one draw the same page, as does a key of a
  removed issue, article or group.
- **A link does one thing in one place.** An article link creates articles in its issue. An
  artworks link uploads to its one article or its one artwork group. Only an editor-in-chief
  creates a group, in the issue detail, so no link creates one. A form key of another link is
  refused, and an upload is removed only by the form that made it.
- **Limits stop a mistake and an abuse.** 30 sends an hour per link, 60 uploads an hour per
  artworks link, consent requests to at most 5 addresses a day per link, and a daily cap on all
  e-mails started from link pages ([product.md](product.md#limits)).
- **The key stays out of the log and out of Sentry.** Both leave the machine. The request log
  writes `/l/…/article` (`withoutLinkKey()` in `app/middleware/public-link.server.ts`), and the
  host's scrubber cuts the key out of an event's address, `Referer`, transaction name and
  breadcrumbs (`apps/web/app/utils/sentry/scrub-sentry-event.ts`). Each has its own list of links,
  because the scrubber runs ahead of the apps, so a new link with a key in its path goes into both.
  Sentry also keeps the process's log lines as breadcrumbs, which the scrubber does not read: a
  line written elsewhere must not name a key.
- **`/l/…` pages answer `noindex` and `no-store`** and set no cookie. The segment is read decoded, as
  the router matches it, so `/%6c/…` is a shared link here, in the log and in Sentry.
- **The link of the activity question is signed, not drawn.** `/l/{round}-{answer}-{HMAC}/activity`
  carries the ID of one person's round, one answer and an HMAC-SHA256 of the two under
  `ACTIVITY_LINK_SECRET`, used for nothing else and compared in constant time before the database is read
  (`app/auth/activity-link.server.ts`). It holds no address and no name.
  - Opening it writes nothing, since mail filters open links by themselves; only the button's `POST` does,
    and the same answer sent twice changes nothing more.
  - What it still may do is read from the round. An altered link, one of an erased person and one that no
    longer holds because of what happened since draw the same page with 404, so the page does not say
    which it was. Only a link past its last day says so (410).
  - The page shows the person's name to whoever holds the link, the one thing it gives away.
  - `Referrer-Policy: no-referrer` keeps the address out of the pages it links to.
  - The links leave only in the e-mails of the job `activity-check`, to addresses on the roster. No
    screen shows them, and neither the log nor a run's record holds one or an address.
  - Whoever reads the mailbox can answer for the person. An editor-in-chief can put the state back.
- **The form key is an idempotency key, not a defence.** The page picks it, so a retry after a
  lost answer creates nothing twice. A script can choose its own, so it does not count against
  automation.

### Cross-site requests

The `csrf` middleware checks `Origin` against `APP_ORIGIN` and a token kept in the session. For
`/l/…` and `/api/…`, `skipWithoutSession()` removes the session, the sign-in and CSRF together. A
page there is protected by its key, or by the signed envelope of Portál, the web or Žádosti, instead. A page under `/l/` or `/api/`
that needs a session belongs behind a guard instead.

### The API

- **Every call proves who made it**, by an envelope signed with its caller's own secret. Only Portál, the web and
  Žádosti call; no background job does, and no path takes a Google token.
- **Portál asks what waits for an address.** The envelope of `/api/v1/portal/waiting` is
  HMAC-SHA256 under `SOURCE_SECRET_PORTAL` over the timestamp and the payload, refused more than
  five minutes off, and a body over 4 KiB is refused unread, a form's included: the form parser
  never runs on `/api/`, nor on `/%61pi/`, which the router reads as the same path. Without the secret the path answers 404. It answers counts, times and links only, never a title, a name or a reply, and the log
  names the outcome, never the address. What a holder of the secret learns is whether an address is
  an editor-in-chief or a proofreader, and how many things wait for them since when, which is what
  Portál shows them. The membership service is asked about an
  address and a group for a yes or a no at most once in five minutes and for a "don't know" once a
  minute, and the process keeps at most 2,000 answers
  (the kit's `sign-in/group-answers.server.ts`), so the memory has a ceiling; a leaked secret
  asking about ever new addresses would still spend the service's quota, and is replaced.
- **The web is told of the roster without an address or a date.** `/api/v1/web/roster` is proved by the
  same envelope under `SOURCE_SECRET_WEB`, with the same limit on the body, answers `no-store` at most 60
  times an hour and is 404 without the secret. The answer is put together field by field, and a test
  holds that no address is in it; the log names counts only. A holder of the secret learns the names,
  the roles, the IDs and who is outside the newsroom, the last of which the web shows to its
  administration alone.
- **Žádosti writes to the roster, and only ever adds.** `/api/v1/zadosti/enrolment/…` is proved by the
  same envelope under `SOURCE_SECRET_ZADOSTI`, reads a body of at most 16 KiB, answers `no-store` at most
  240 times an hour for both calls together and is 404 without the secret. An acceptance adds a person,
  a role or an address, or returns somebody to the newsroom. It never takes anything from anybody,
  never renames them, and is written once for each enrolment. It does more than add a new entry, because
  whoever enrols may have been in the newsroom before, and a second record would be the mistake; the
  editor-in-chief in Žádosti says which of the two it is. The lookup answers only those who have the
  name or the address asked about, with their addresses and days, by which the editor tells them apart.
  Of an enrolment written before, both calls say when its person was erased since, or Žádosti would
  finish the acceptance of somebody who asked to be forgotten.
  Publikace takes Žádosti's word for who accepted (`acceptedBy`), as it does for the decision. A holder
  of the secret could put a made-up name on the web's page of the newsroom, which an editor-in-chief
  sees in _Redakce_ and takes back there; the log names the outcome only.

### Outbound calls

- **The Mailer** gets an envelope signed with HMAC-SHA256 over the timestamp and the payload, and
  refuses one older than 5 minutes. Every message carries an idempotency key.
- **The reply checker** (`SCRIPT__Mail__Reply_Check`) gets the same envelope under a secret of its own, and
  refuses one older than 5 minutes. It is asked about known senders under the subjects it allows, gives back
  their conversations and can neither send nor delete. The app gets no credentials of the mailbox. Whoever
  held the secret could read those conversations, whose tags and senders they would have to know; it is
  replaced in both places at once.
- **Somebody's mail passes through the process** when their consent is archived: every conversation with a
  reply comes with the answer, 32 MB at most, and one PDF at a time goes to Drive and back. All of it is in
  memory for the length of the run. The database keeps the latest reply's text, 10,000 characters at most, until
  the consent is archived, and the IDs. No text and no address is logged or reported to Sentry, not even in the
  message of an answer that could not be parsed. The temporary Doc is made in the `Licence` where the PDF
  goes, so nobody sees it who may not see the PDF, and ends in the bin.
- **The membership service** gets its secret in the body over HTTPS. A replayed request only
  repeats a yes or a no (`03` row 40). The service answers about any group of the domain, so a leaked
  secret could ask about each, one address and one group at a time, but could list neither groups nor
  members; the remedy is a new secret in the service and in every app that calls it.
- **The Drive token** is sealed with AES-256-GCM, with a random IV, and the key must be 32 bytes.
  Only `DRIVE_ACCOUNT_EMAIL` with the `drive` scope and a refresh token is accepted when the
  account is connected (`14h`). A revoked grant is noticed at the first `401` from Drive or the
  next refresh, at most an hour after it was revoked; its access token, already dead at Google,
  is the only thing left in memory until then.

- **The Docs' comments and suggestions** are read by the comment digest, and the suggestions also when a
  final version is marked, within the `drive` scope the account holds. Of the suggestions the app asks for
  their IDs and status alone, so no text of the document comes with them. The text of a comment is in memory
  while an answer is read; only the IDs and hashes of what is new, or that a suggestion is open, leave the
  module that reads it (`drive/doc-comments.server.ts`). Neither the text nor who wrote it is stored, logged
  or reported to Sentry, not even in the message of an answer that could not be parsed. The e-mails go to
  the article's authors alone and say that something came, not what.

- **The content of an article's Doc** is read without its suggestions when a final version is marked, and again by
  the issue detail and the print handoff once an approved Doc moved after its PDF, and by the print handoff before and
  after it copies a text for the graphic designer (`drive/doc-changes.server.ts`). It is in
  memory while an answer is read. Only its SHA-256 is stored, beside the PDF's, and neither the content nor
  a part of it is logged or reported.

- **The PDF of a final version passes through the process** on its way to its authors (`drive/final-version-pdf.server.ts`):
  one at a time and 10 MB at most, read no further than that. It goes only when its SHA-256 is the one stored at the
  marking, which the clause in the e-mail quotes, so nobody consents to a file somebody put in its place on Drive.
  It is in memory until the Mailer took it for every author of the version, and is neither stored nor logged.

- **An approved text passes through the process** when the print handoff replaces the one the graphic designer
  has with a newer version: the .docx of a copy without comments and suggestions, one at a time and
  10 MB at most (`drive/print-files.server.ts`). It is in memory until Drive takes it, and is neither
  stored nor logged. Everything else in the print folder, every artwork included, is copied by Drive
  itself. The copies inherit the print folder's sharing; the job shares nothing.

### Files and what is written out

- **An upload is identified by its bytes**, not by its name or the type the browser declared.
  A file that is not an image is kept as `.bin` and refused on its card. It is stored as its
  SHA-256 with an extension, and nothing uploaded is ever served back by the app.
- **Text from a form is escaped wherever it lands.** Pages escape it through JSX, and e-mails and
  licence HTML through `escapeHtml`. Sheets are written with `valueInputOption: RAW`, so a cell
  that starts with `=`, `+`, `-` or `@` stays text. Drive queries escape their quotes.
- **An e-mail's HTML is written anew before Drive gets it** (`drive/clean-mail-html.server.ts`): only the
  listed tags of a text, a list, a table and a quote, and links to `http(s)` and `mailto`. Scripts, styles,
  frames and forms go, and so do pictures, whose address Google would otherwise fetch from a stranger's server;
  their description stays. A text a style hid shows, since the PDF is the proof of what came.
  A mail of more than 2,000,000 characters or 50,000 elements is never built whole, and what is written of a
  conversation is counted, 8,000,000 characters at most, since a few kilobytes of
  open tags could take all the memory and end the process for every application; past either, a mail's plain text, which the reply was judged by, goes into the PDF instead. It counts too, and a conversation that does not fit even so is not filed: its batch says _Chyba_, since a proof is never cut short.
- **The app never deletes for good and never shares.** It only moves files to the bin, found by
  stored IDs and the attempt's key. It sets no permission on any file.

### Startup and configuration

- **Production is the default.** The development fallbacks apply only when `NODE_ENV` is
  `development` or `test`; unset or any other value is production (`isProduction()`).
- **Production never falls back.** `createPublikace` refuses to start without the domain, the
  origin, the OAuth client, the secrets, the Drive account, the folders, the Mailer, the
  membership service and the key of the activity question's links. Without the reply checker it starts, warns and fails the runs of the two jobs that ask it. It also refuses to start when nobody could ever change
  the access list, or when `SOURCE_SECRET_PORTAL`, `SOURCE_SECRET_WEB`,
  `SOURCE_SECRET_ZADOSTI`, or `ACTIVITY_LINK_SECRET`, is set shorter than 32 characters.
- **The host never starts it outside production on Fly.** It hands Publikace its own `NODE_ENV`,
  never a `PUBLIKACE_NODE_ENV`, and refuses to start it when the machine is on Fly and that value
  is not `production` (`server/app-environment.ts`). Any other host that forgets it gets
  production and its refusals.
- **The fake app never runs as production**, an unset `NODE_ENV` included, and binds only to
  `127.0.0.1`.
- **`.env` is never opened by tools or agents**, and the repository holds only fictional data on
  the `.test` domains ([AGENTS.md](../AGENTS.md#data-rules)).

## Accepted risks

- **The web's process holds Publikace's secrets.** The host serves every application from one
  process (#1082), so every `PUBLIKACE_*` secret and, once read, the token of `publikace.app@`
  are within reach of anything that compromises the web or one of its dependencies. An uncaught
  error in the web, and an error Publikace reports through the host (a 500, a record that keeps
  failing, a refused start, a misconfiguration), reaches Sentry with its request's address, the
  query and a link's key cut out (`scrub-sentry-event.ts`), tagged `app: web` or
  `app: publikace`. Two processes would close this and cost a second Node runtime on the
  1 GB machine (log 0084).
- **A forwarded link works for whoever holds it.** That is the price of no sign-in from a
  messenger's browser (`02a`). It is limited to one action in one place. The newsroom's link and
  an artwork group's link can be renewed by an editor-in-chief (`02d`, `02g`); an article's
  artworks link ends with the issue. A renewed link starts its limits from nothing, since they
  count per link.
- **A Doc's link is the right to edit it.** An author outside the domain needs no account. A
  person who should no longer edit is removed by moving the file, not by the app.
- **The record may lag.** A sheet that does not answer is a log line `[drive] … was not written`,
  nothing on a screen (`00d`), and the nightly rewrite mends it.
- **Closing an issue leaves its files shared.** Cutting the inherited link sharing takes a Manager
  of the shared drive, which `publikace.app@` is not (cz.vednemesicnik.publikace#120).

## Personal data

| Data                                                                                                                               | Whose                                                                                          | Why it is kept                                                                                     | Kept until                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Names and addresses of authors                                                                                                     | outside the newsroom                                                                           | the welcome e-mail, the clauses, the record of who agreed, for 12 months a proposal for the roster | not decided (`S-10`)                                                                                         |
| Names and addresses of providers, author and source of each artwork                                                                | outside the newsroom                                                                           | the licence and its consent, for 12 months a proposal for the roster                               | not decided (`S-10`)                                                                                         |
| Reply texts and answers                                                                                                            | both sides of the conversation                                                                 | the decision in _Ke kontrole_                                                                      | not decided; the proof itself is the archived conversation                                                   |
| Editors' names on steps                                                                                                            | the newsroom                                                                                   | who verified a consent, took or marked a text                                                      | not decided                                                                                                  |
| Name and address of who changed a person on the roster last                                                                        | the newsroom                                                                                   | _Poslední změna_ in the person's dialog                                                            | the next change, or the editor's own erasure from the roster                                                 |
| Name and address of who started a job by hand (`job_starts`)                                                                       | the newsroom                                                                                   | _Spustit teď_: the history names who started a run                                                 | 30 days; with the job's last run without an error until a newer one                                          |
| The roster: name, addresses, roles, since when, in or outside the newsroom                                                         | the newsroom, past members included                                                            | who works with the newsroom, in what role, and a return without a new record                       | the person asks for erasure                                                                                  |
| An address held back as a proposal for the roster, for what, and whether by an editor or an erasure                                | outside the newsroom, or erased from the roster, an address their record did not have included | not to propose a dismissed address again, nor an erased person for what they sent before           | 12 months from the dismissal or the erasure                                                                  |
| The activity question: when it was asked, how it ended, the addresses it went to, the day last added, returned or accepted         | the newsroom, past members included                                                            | to ask nobody twice and to drop nobody by mistake                                                  | a year after the round ended, when the next one begins; the day with the person's record                     |
| Address and Google name of whoever signed in (`people`)                                                                            | the newsroom                                                                                   | who changed Settings, and the names in Přístup                                                     | while a change of Settings, a named account or a session names them; at least an hour from the first sign-in |
| Changes of Settings: the address of an account, a group, an administrator, the proofreaders or the connected account, who and when | the newsroom, former accounts too                                                              | who had access, administered and got the digest when                                               | for good                                                                                                     |
| Sessions                                                                                                                           | the newsroom                                                                                   | sign-in                                                                                            | deleted after they expire                                                                                    |

Until a retention period is decided, nothing personal is deleted except expired sessions, the people who
signed in and whom nothing names any more, the
starts of jobs by hand after 30 days (the last run's without an error once a newer one ends so), the addresses held back as proposals after their twelve months, the old rounds of the activity question, and a person taken off the roster on their request.

**A request for erasure from the roster** is carried out by an administrator, in this order:

1. _Odebrat ze soupisky…_ in the person's „⋯“ on `/newsroom` (`16i`). It deletes the record with its
   addresses and roles at once, and empties the name and address of who changed a record last wherever
   the name is this person's or the address one of theirs. An account with another name and address
   than the roster has is not recognised. `roster_removals` keeps only the ID the record had and when it went, so
   that an erasure can be told from a row lost by accident. What an enrolment accepted in Žádosti wrote
   (`roster_enrolments`) stays without the person, only the enrolment's ID, the time, the outcome and
   the roles, so that the acceptance sent again does not bring them back. The rounds of the activity
   question go with the person, and their links stop working. An address of theirs that stands at
   an article or artworks of the last twelve months is marked in `roster_dismissals`, or the app
   would propose the erased person at once. So is another address that such a contribution carries
   under the same name, whatever the case and the diacritics, unless somebody else on the roster has
   that name or that address. Those rows, one for each kind of contribution and without a name, are
   kept for twelve months, and the manual says so. They hold back only what was sent before the
   erasure. No screen tells an editor that a proposed person was once erased, though the database
   does tell a mark from an editor's dismissal. What the app cannot recognise is an older
   contribution from another address under another name, or under a name somebody else on the roster
   has, and an older article whose author's address an editor corrects after the erasure: when
   _Návrhy_ shows one, dismiss it. The database is opened with
   `isErasingDeleted`, so the deleted rows are overwritten in its file, which is then written anew
   (`eraseDeletedRows`). When another process holds the file, a `[database]` line in the log says that
   copies SQLite moved between pages may stay until the daily sweep, or the app's next start, writes
   the file anew.
2. Decide about what stands elsewhere, since the roster does not reach it: the names under articles
   and artworks here, an editor's name on their steps and in Přístup, the changes of Settings that name them or their
   address, and the person's account on the web. Their row in `people` goes by itself once they have no
   account in Přístup and no session, unless they changed Settings: then it stays for good, as the
   changes do. Their author on the web goes with the web's next sync when nothing refers to it; one that stands
   under an article, in an approval or in a history, or has an account, stays, only no longer tied to
   the roster. It can then be renamed there; the web deletes it only once nothing refers to it and it
   has no account.

The web keeps a copy of everybody's name, roles and state, past members included, which follows the
roster; it never gets an address or a date. Its public page `/editorial-board` shows the names of
those in the newsroom under their roles, and nobody else.

The backups of both databases hold the record until they are pruned, two years after they were made
([docs/\_manual-database-backup.md](../../../docs/_manual-database-backup.md)). After a restore of
Publikace's from one, the erasure is carried out again.
