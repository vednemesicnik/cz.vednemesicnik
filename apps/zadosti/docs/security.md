# Security and privacy

What Žádosti protects, from whom, and how. Read it with [architecture.md](architecture.md).

**Status: built, released as Účty (`ucty-v1.0.0`, #1174) and renamed Žádosti in #1585**. Where Žádosti does what Publikace does, the control
is Publikace's ([apps/publikace/docs/security.md](../../publikace/docs/security.md)) and is only
named here.

## What is worth protecting

| Asset                                                                                                                                                                     | Why it matters                                                                                                                                              | Where it lives                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A waiting request                                                                                                                                                         | an administrator creates a working identity of the association from it: a forged one is an account for a stranger                                           | `requests`                                                                                                                     |
| Personal data of applicants for an account: name, contact address, role, message                                                                                          | people who may never get an account, under GDPR                                                                                                             | the database, the notice e-mails, the sending mailbox's Sent folder                                                            |
| Donors' data: name, date of birth or company number, address, contact address, bank accounts                                                                              | enough to pose as the donor or to profile them, and the most sensitive data the app takes from the public                                                   | the database until the request is decided, the volume's snapshots 5 days more; never the notice e-mail or the uploaded backups |
| Enrolments: name, contact address, phone, what the person would like to do                                                                                                | people who want to join the newsroom, many of them minors, and a number that reaches them                                                                   | the database, the volume's snapshots 5 days more; never the notice e-mail or the uploaded backups                              |
| Applications for membership: name, date of birth, address, contact address, phone, and the signed declaration                                                             | an identity whole on one sheet with a signature, often a minor's and a guardian's                                                                           | the database, the declarations' folder beside it, the volume's snapshots 5 days more; never an e-mail or the uploaded backups  |
| Codes                                                                                                                                                                     | each one proves an address                                                                                                                                  | `codes`, as SHA-256 only                                                                                                       |
| Sessions, the administrator and each kind's group                                                                                                                         | decide who sees which queue of requests and decides them                                                                                                    | `sessions`, `administrators`, `kind_groups`, the membership script                                                             |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GAS_MAIL_SEND_SECRET`, `GAS_GROUP_MEMBERSHIP_SECRET`, `STATUS_SECRET_<CALLER>`, `SOURCE_SECRET_PORTAL`, `ROSTER_SOURCE_SECRET` | forge a session, send mail as the sending mailbox, ask about any address or group; the last puts people on the newsroom's roster, whose names the web shows | `.env` locally, `fly secrets` as `ZADOSTI_<name>` in production                                                                |
| Refresh token of `zadosti.app@`                                                                                                                                           | reads, changes and deletes whatever that account reaches on Drive: the members' register and the signed declarations                                        | `app_account`, encrypted; its key `TOKEN_KEY` in `fly secrets`                                                                 |
| The mail budget                                                                                                                                                           | the sending mailbox's Gmail quota, which the administrator's e-mails need too                                                                               | the limit counters, `PUBLIC_MAIL_PER_DAY`                                                                                      |
| The status API                                                                                                                                                            | answers whether an address has asked for an account                                                                                                         | `/api/v1/requests/status`                                                                                                      |
| Portál's question                                                                                                                                                         | answers a person how many requests wait in each queue they decide                                                                                           | `/api/v1/portal/waiting`                                                                                                       |

What the app does **not** hold is part of the design: no password, no administrator's right in
Workspace, no Google token of any account but its own `zadosti.app@`.

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    ANON["Anyone<br/>the public form"]
    ADM["Administrator or group member<br/>with a session"]
    CALLER["Another app's server<br/>with its secret"]
  end
  subgraph Host["Fly.io machine, one process"]
    HOST["The host<br/>routes by Host"]
    APP["Žádosti<br/>createZadosti(environment)"]
    OTHER["The other applications"]
    DB[("SQLite<br/>on the volume")]
  end
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    MAIL["Mail service<br/>the sending mailbox"]
    MEMBER["Membership script<br/>SCRIPT__Auth__Group_Membership"]
    DRIVE["Drive<br/>the membership shared drive"]
  end
  CONSOLE["Admin console<br/>(a person, by hand)"]
  ANON -- "form, code, /manual, no cookie" --> HOST
  ADM -- "session cookie, CSRF" --> HOST
  CALLER -- "HMAC envelope" --> HOST
  HOST -- "zadosti.vednemesicnik.cz" --> APP
  HOST --> OTHER
  APP --> DB
  APP -- "code + PKCE, then userinfo" --> OAUTH
  APP -- "HMAC with a timestamp" --> MAIL
  APP -- "address, group, secret" --> MEMBER
  APP -- "as zadosti.app@" --> DRIVE
  ADM -.-> CONSOLE
```

The dotted line is the one step the app leaves to a person: creating the account.

## Threats and controls

### A request for somebody else

- **The contact address is proven by a code** before anybody sees the request. Whoever cannot
  read that mailbox cannot send a request in its name.
- **The name is not proven**, and cannot be: an applicant could ask as somebody else from their
  own address. The administrator's check of who it is (product decision 2) is the control; the
  notice shows the contact address beside the name for that reason.
- **The account's first password never goes through the app.** Google sends the sign-in details
  to the contact address when the administrator creates the user, and asks for a new password at
  the first sign-in (product decision 3).

### The code

- **8 characters from an alphabet without look-alikes**, drawn from a CSPRNG; stored as SHA-256,
  never in the clear, never in a log.
- **Valid 15 minutes, 5 attempts**, then a new code is needed, and only the newest code counts.
  At most 3 codes to one address an hour, so a stranger cannot flood a mailbox.
- **The code e-mail carries the code and nothing the form carried**: no name, no link, no
  Reply-To, as the membership application's, so that a forged form puts nothing of the forger's
  into a stranger's inbox. Under the code stands only the ending every e-mail of the apps
  carries, the association's own text, without a line about answering. The one address in it is
  the magazine's logo, an image on the magazine's own site.

### Telling whether an address has asked

- **The form answers the same way** whether a request from the address is waiting or not, until
  the code is entered. Only the owner of the address learns it.
- **The status API answers only callers with a secret**, and only _waiting or not_, and since
  which day. It never says done or declined, the name, or the kind.
- **Portál's question tells nothing about an asked address** but whether it is the administrator:
  anybody else gets the same empty list, whether requests wait or not, and the administrator
  gets a count and the time the oldest started waiting, never whose they are.

### Abuse of the public page

- Limits per IP, per address and a daily cap on all e-mails started from the public page
  ([product.md](product.md#limits)). The notice to the administrator takes no place under the
  cap: each one follows a code e-mail the cap counted, at most one per request, and a full cap
  would otherwise drop the notice of a request already stored.
- A form or a code with a field over its limit is refused before anything is stored.
- The account's form refuses a contact address on `AUTHORIZED_DOMAIN`: whoever has one already has
  an account. The donation's and the enrolment's take one, since a colleague may donate or join the
  newsroom, so a stranger can have a code sent into the association's mailboxes, 3 an hour to one
  address and under the daily cap; the e-mail carries nothing the stranger wrote.
- The IP address the limit counts is `Fly-Client-IP`, which Fly sets and a client cannot; Žádosti's
  DNS record is not proxied by Cloudflare, so it is the applicant's.
- The form carries a one-time key: 32 random bytes, of which only the SHA-256 is stored, on the
  request it made and only while that request is unverified. A send that repeats the key finds
  only that request, so it takes no place under the limits and sends nothing; a key nobody
  stored, or one of the wrong shape, finds nothing and is a first send. The key is in the page,
  so only the browser that holds the form has it.
- The form carries a honeypot: a text field that is not drawn, so no person, screen reader or
  autofill fills it, and the instant the form was drawn, signed with `SESSION_SECRET`. A send with
  the field filled, with no valid stamp, or sooner than 1 s after the form was drawn is checked
  before anything else, so nothing is counted or stored and no e-mail goes. Its answer is a sent
  form's (`303` to `/form/account/code` and an `zadosti_request` cookie of the same shape), and the code step it
  leads to sends it back to the form, as for a request that is gone: a bot that follows it, or
  times the answer, can still tell. A person whose form was drawn before the secret it was signed
  with left `SESSION_SECRET` is dropped the same way. It stops a bot that fills every field
  or posts at once. A bot written for this form, which leaves the field empty and waits, gets
  past it: the limits and the daily cap remain the defence. The honeypot is shared with
  Schůzky's open link: the fields are `FormStampFields` in `packages/ui`, the check is
  `form-stamp.server.ts` in `packages/server-kit`, and each form signs for a purpose of its own.
- The outcome kept for a lost answer is found only by the hash of the cookie's token, which only
  the browser that sent the right code holds, and it says no more than that browser's
  `/form/account/sent`
  would have said.
- The form (`/form/account`) answers `no-store`; the `from` parameter is matched against the apps
  `app/domain/entry-sources.ts` names and an unknown value is ignored, so it is neither shown,
  stored nor put into a link. No page of the applicant's links to the app the person came from.

### The donation form

A second public form without a sign-in, `/form/donation`. Everything above holds for it, through the
same code (`app/actions/form/code-flow.server.tsx`): the code, the honeypot with its signed instant,
the one-time key, `no-store` and the refusal of a cross-site `POST`. What is its own:

- **It is closed until somebody can decide.** Every path under it answers 404 while the kind has no
  group, so no donor's data is stored that nobody may see.
- **The limits are shared**, one count for all the forms, so another form opens no
  budget of its own: 10 forms an hour from one IP address
  ([20 for an enrolment](#the-enrolment-form)), 3 codes an hour to one address, the app's
  daily cap. The form sent only to add or remove an account field (`intent`) stores, counts and mails
  nothing, and keeps the stamp it came with.
- **Its cookie is its own**, `zadosti_donation` with `Path=/form/donation`, and so is the purpose its
  stamp is signed for: neither opens the other form's code step.
- **The code proves the mailbox, not the donor.** Anybody can write somebody else's name and accounts.
  The person who decides finds the payment first, and the confirmation says only what was paid; it
  goes to the contact address, so whoever decides compares it with what they know of the donor.
- **A field the donor type does not have is not read**, and a year, a donor type or a count of
  accounts the form does not offer is refused as forged, except the year before the oldest offered,
  which a form open over New Year may still send.

### The donors' data

- **Only the donations' group sees it.** The administrator who sets the group does not, unless a
  member of it; the rule is the one of § Signing in, and who sees what.
- **The notice e-mail carries the year and a link only.** It goes to a group, so a copy lands in
  every member's inbox, where the app cannot delete it. It has no Reply-To.
- **Deciding deletes.** Marking a request as sent, or ending it, deletes the request with its codes,
  history, details and accounts, the outcome kept for the donor's browser and the count of codes sent
  to the address, in one transaction.
  The app asks first and says that it cannot be taken back.
- **The database file keeps no deleted row.** It is opened with `secure_delete`, which overwrites
  one, and after each such deletion and every hour the file is written anew and its write-ahead log
  emptied, since SQLite leaves copies of rows it moved between pages. What may be left of a donor for
  24 hours is the IP address among the limits' counters, tied to nothing, and another form of theirs
  whose code was never entered.
- **The uploaded backups leave the donation requests out**, because the bucket keeps a backup for
  two years: `scripts/backup-database.sh` deletes them, the outcomes and the limits' counters from
  its copy and vacuums it. Its test reads the packed file for a donor's data. The volume's daily
  snapshots on Fly are the one copy left, 5 days, and the form tells the donor so.
- **A waiting request is not deleted by itself.** It waits until somebody decides it, and Portál's
  card and the panel's count show the group how many do.

### The enrolment form

A third public form, `/form/enrolment`, over the same code as the other two. What is its own:

- **It is closed until an acceptance has somewhere to go and somebody to make it**: every path under
  it answers 404 without `ROSTER_SOURCE_URL` and `ROSTER_SOURCE_SECRET`, or while the kind has no group.
- **It tells nobody who is on the newsroom's roster.** No page of the form asks Publikace, so its
  answers cannot differ. That an enrolment from the address waits is said only after the right code.
- **20 forms an hour from one IP address instead of 10**, over the count all forms share, since a class
  enrols from one network. The two limits that protect somebody else's mailbox stay: 3 codes an hour
  to one address and the daily cap.
- **Its cookie is its own**, `zadosti_enrolment` with `Path=/form/enrolment`, and so is the purpose its
  stamp is signed for.
- **The phone is not proven.** The code proves the mailbox, so a stranger's number can be written into
  the form; whoever decides talks to the person first.
- **The notice carries a link only**, no name, address or phone, and no Reply-To: a copy lands in
  every member's inbox, where the app cannot delete it.
- **Only the editors-in-chief's group sees an enrolment**, not the administrator who sets the group,
  unless a member of it.
- **The uploaded backups leave enrolments out**, as they do donation requests, so no backup holds the
  data longer than 5 days after the app deletes it. The form says only that an enrolment is deleted
  6 months after the decision, which a copy kept for two years would make untrue. A phone number
  typed into a form that was never verified goes with its request within 24 hours and is overwritten
  in the file.

### The application for membership

A fourth public form, `/form/membership`, over the same code as the others, and the first that takes
a file. What is its own:

- **It answers 404 everywhere** while the kind has no group.
- **Its cookie is its own**, `zadosti_membership` with `Path=/form/membership`, `HttpOnly` and signed.
  After the right code it lives as long as the draft, 30 days. It holds a random token and none of the
  details; whoever uses that browser meanwhile can open the draft. The page warns of it on a shared
  device and offers to delete the draft, which deletes the row and the cookie.
- **An upload is read only for a draft whose address was proved**, and after it took its place under the
  limit of 20 forms an hour from one IP address. The form is left out of the app's form parser, so
  nothing of a file is read before that. The body is read up to 8 MB, whatever `Content-Length` says,
  and for 120 s at most. Four uploads are read and stored at once and the others wait, since the apps
  share one process's memory.
- **The type is told by the file's first bytes**: PDF, JPEG or PNG. The name and the type the browser
  sent are dropped, so neither is stored or shown. The file is not opened, converted or scanned for
  malware: whoever opens it does so in their own browser's viewer.
- **That an application from the address waits** is said only after the right code.
- **The sheet to print** is a page of its own for the draft's browser alone: `no-store`, a
  `Content-Security-Policy` that runs no script and loads nothing, framed only by the app itself.
  What the applicant typed is escaped in it.
- **The notice carries a link only**, and _Received_ only the application's code and how long it is
  kept: neither has the name, the date of birth, the address or the declaration.
- **The application's code opens nothing.** It names an application in an e-mail to `clenstvi@`.

### The signed declarations

- **A folder beside the database** (`/data/zadosti-scans`), readable by the app's user alone, one file
  per application named by a CUID. Nothing in it says whose a file is; that is in the database.
- **Only a member of the kind's group reads it**, at `/requests/:id/scan`. Every request asks the access
  rule, whose answer about a group is at most 10 minutes old; anybody else signed in, the administrator
  included, gets the 404 of an application that is not there, and nobody signed in the sign-in.
- **It is a stranger's file on the app's origin**, so it is served as the type its first bytes had, with
  `nosniff` and a `Content-Security-Policy` that runs no script, loads nothing and lets no page frame it.
  It is `no-store` and `noindex`, and its file name says nothing of the person. What the reader's own
  browser or viewer keeps after that, a downloaded copy above all, is out of the app's reach.
- **Reading one is not recorded**, as opening any other request is not.
- **Together at most 200 MB**, because the folder shares the volume with every app's database, which a
  full volume would stop. Over it, an upload is refused as not saved and the error is reported.
- **A file goes with its application.** It is written before the row and deleted when the row does not
  come about; an hourly sweep deletes any file that no row names.
- **The uploaded backups have none**, neither the files nor the applications
  (`scripts/backup-database.sh`), as with the donors' data. The volume's daily snapshots on Fly
  hold them for 5 days.

### Accepting an enrolment

An acceptance leaves this app: it puts a name on the newsroom's roster, and from there on the web.

- **Only a member of the group accepts**: every action reads the access rule, whose answer about a group
  is at most 10 minutes old, and the roster keeps their name and address as the author of the change.
- **The calls are signed**, with a secret of this pair of apps alone (`ROSTER_SOURCE_SECRET`), over
  `https://` in production, with a time limit and a cap on the answer; a redirect is refused. An answer
  the app cannot read counts as no answer. What the secret may do, and why it cannot remove or rename
  anybody, is in [Publikace's security document](../../publikace/docs/security.md).
- **Nobody is written twice.** The enrolment's id is the key of the write, so a repeated call gets the
  first result. A lost answer leaves a mark instead of a guess, and _Nepřijmout_ asks Publikace first;
  while the acceptance may still be on its way, 6 minutes from when it was sent, it does not go through.
- **The dialog's choice is checked again at the send**: an acceptance names everybody the dialog showed,
  and when the roster has other matches by then, nothing is written.
- **The dialog shows other people's addresses**, those the roster holds for whoever has the address
  or the same name, so that it can be told who they are. The editors-in-chief see the whole roster in
  Publikace; a member of the group who has no access there sees these few here.
- **The WhatsApp link hands the number to WhatsApp** when it is opened, never before: it is an ordinary
  link with `noreferrer`, and nothing of WhatsApp is loaded in the page. The form does not name the
  service: it says that the data serves to get in touch with the person, and which service the panel
  links to may change.
- **The answers to the two e-mails go to `redakce@`**, the newsroom's public address, so the deciding
  group need not take mail from outside the domain. Whoever gets that address's mail sees the answer and what
  it quotes, the reason of a refusal included, and the app cannot delete it there.

### Signing in, and who sees what

- As Publikace: Google's OAuth code flow with `state` and PKCE, userinfo over the back channel,
  `email_verified`, `hd` equal to `AUTHORIZED_DOMAIN`, and then the account must decide at least
  one kind of request: the listed administrator, or a member of a kind's group. The domain alone
  is not enough: every member is on it. When the membership script cannot answer and nothing else
  lets the account in, the sign-in is refused with _Přístup se teď nepodařilo ověřit_, never let
  through.
- A session lasts 7 days from sign-in, fixed; the cookie is `HttpOnly`, `SameSite=Lax`, `Secure`
  and `Path=/`, since the app is signed in from its root; the public forms and the API never read
  it, and no session middleware runs there to answer with one; the id is rotated at sign-in and
  sign-out, and sign-out is a `POST`. Beside it, as in Publikace, `zadosti_signed_in_until` holds
  only the instant the sign-in ends, so a browser without a session can be told it expired; it
  goes at sign-out and once the expiry has been said. The administrator follows `ADMIN_EMAIL` at
  every start: an account it replaces is marked removed and its sessions are deleted in the same
  transaction. Changing who administers needs the deployment's secrets; no request can.
- **Silent sign-in.** A request that needs a sign-in and has none goes to Google first with
  `prompt=none` and `hd`, through the same client and the same checks: while the browser holds one
  Google session on the domain, the person is let in after a redirect. The request that finds the
  sign-in expired goes to the sign-in screen with that message, and only a later one may sign in
  silently. None is made in the 7 days after a sign-out here, until a sign-in by choice, and at most
  one in 10 minutes; both are kept by one signed `HttpOnly` cookie, `zadosti_choose_account`. Every
  other answer, Google's or the app's own refusal, ends on the sign-in screen without a message, and
  an answer other than Google's four that only ask for a choice writes a log line. A member who
  decides no kind is refused as quietly, and their address is shown nowhere.
- **Who sees which queue is decided in one place**, `app/auth/access.server.ts`, and it is the
  central control of the app: every page and action of the administration, Settings, the session's check
  and both APIs read it, and nothing else decides. For an address it says whether it is the
  administrator and, per kind, _decides_, _not_ or _unknown_. The administrator decides the account
  kind always, and another kind only through its group: being the administrator opens no other
  queue. A group is asked of the membership script, with the script's secret in the body over
  HTTPS, through the server kit's group answers: a yes or a no is kept 10 minutes from when it was
  asked, and asked again in the background from 5 on; a failure is kept 1 minute, never in place of a
  yes or a no that still holds. A group the script does not know counts as no; only a failure is
  _unknown_. The script answers about any group of the domain, so a leaked secret could ask about
  each, one address and one group at a time, but could list neither groups nor members; the remedy is
  a new secret in the script and in every app that calls it.
- **A kind not decided is not there**: its queue, its requests' pages and every action on them
  answer 404 and write nothing, so a member of one group learns nothing of another kind, not even
  that its request exists. **An uncertain answer shows nothing**: the queue and the request's page
  of a kind whose answer is _unknown_ show only a strip with _Zkusit znovu_, no name, address or
  count. A person who decides no kind any more is signed out at the next request, within the
  10 minutes an answer is kept; one whose answer is only uncertain stays signed in.
- **Settings is the administrator's alone**, 404 for anybody else. Only a group on
  `AUTHORIZED_DOMAIN` that the membership script knows is saved, asked again at every save; every
  change is kept in `settings_changes` with both groups, who made it and when, read at
  `/settings/changes`, and nothing in the app deletes it. So is who connected the app's account.
  Without the membership script configured no group can be set, and the account requests stay the
  administrator's alone.
- `/manual` is open to anybody: a static page with screenshots of fictional data, served above the
  session, so it sets no cookie and reads nothing from the database. It answers `noindex`, so a search
  engine leaves it out.
- Every screen but the public form, the code, the sign-in and the manual is behind
  `requireDecider()`, and each then asks the access rule about the kind it shows.
  The app is signed in from its root: the session, the sign-in and CSRF run on every path but two
  named prefixes, the public forms under `/form` and the API under `/api`
  (`app/middleware/sessionless.server.ts`). The prefix is read from the path's first segment
  decoded as the router decodes it, so `/%66orm/…`, which the router serves as a form, gets no
  session either, and no encoding opens a page of the administration without one; a raw prefix
  check would let `/%66orm/…` through (Publikace's #1551). The paths from before the move
  (`/admin/…`, `/code`, `/sent`) answer 404.
- CSRF: `Origin` against `APP_ORIGIN` and a token in the session for signed-in pages. The public
  pages have no session: every `POST` is refused when it comes from another site, by its
  `Sec-Fetch-Site`, else its `Origin` (`cop`). The code step is bound to its unverified request by
  a cookie of its own, `zadosti_request` (`HttpOnly`, `SameSite=Lax`, signed, `Secure` in
  production): it holds a random token, and the request stores only the token's SHA-256. The
  cookie is no session; a cross-site `POST` arrives without it.

### The status API

- The envelope is HMAC-SHA256 over the timestamp and the payload, compared in constant time; more
  than 5 minutes off, either way, is refused. The secret is checked before the payload is parsed,
  and a body over 4 KiB is refused before it is read; the form parser, with its far larger limit,
  runs on every path but the API's, so no content type hands the body to it first.
- The path lies outside the administrators' group, so no session, sign-in or CSRF runs for it.
  `cop()` lets a request with neither `Sec-Fetch-Site` nor `Origin` through, which is what a
  server's `fetch` sends, and refuses a browser's cross-site `POST`.
- One secret per caller, at least 32 characters; the log names the caller and the answer, never
  the asked address.
- No rate limit: only a holder of a secret gets an answer, and the answer is one bit and a date.
- It answers about account requests only, so a request of another kind is never revealed to an
  app that asks about an address.
- A replay within 5 minutes only repeats a yes or a no.

### Portál's question

- The same envelope, limits and refusals as the status API, checked by the server kit's
  `answerPortalWaiting`, under `SOURCE_SECRET_PORTAL` alone, at least 32 characters; without it
  the path answers 404. It lies under `/api`, so the form parser, the session, the sign-in and
  CSRF stay off it as off the status API.
- A person gets one card per kind the access rule says they decide, and none for a kind whose
  answer is uncertain. The administrator's account card needs no answer from the membership
  script; a group member's waits on it, at most as long as the kit's call allows. The answer thus
  tells Portál's secret holder whether an address decides a kind, which Portál needs to show it.
- The card is a count, an instant and the requests' list, never an applicant's name, address,
  kind or message; every answer is `no-store` and sets no cookie, and the log names the caller and
  the outcome, never the asked address.
- No rate limit: only Portál holds the secret, and the answer is one count.

### The app's Google account

- **What it reaches is set in Workspace, not by the scope.** The app asks for `auth/drive`, all of
  Drive and the sheets on it, since nothing narrower writes into a folder the app did not create. The account is therefore
  a member of the membership shared drive only, holds no administrator's role and is nobody's
  mailbox.
- **Only the administrator connects it**, by a `POST` with the CSRF token, and Google's return is
  checked by `state` and PKCE and taken only for `APP_ACCOUNT_EMAIL` with the whole permission.
  Another account is refused by name and nothing of it is kept.
- **The refresh token is encrypted at rest** with `TOKEN_KEY` (AES-256-GCM), so a copy of the database
  or of a backup does not hold it readable. A changed `TOKEN_KEY` disconnects the account. The access
  token is in memory only, and the log leaves out the query of Google's return.
- **The members' data pass through the app when an admission is recorded, and stay nowhere.** To find the
  last row it asks for the whole tab, since a row written by hand may lack any cell. It looks only at the
  names of the columns and at which rows are empty: nothing of the answer is stored, logged or shown.
- **Everybody with an account on the domain may see a member's first name and surname, and nothing else.**
  The names come from a sheet of their own, open to the domain for reading, which a formula fills from the
  members' sheet without those whose membership ended. The members' sheet itself stays with the drive's
  members, and the app writes neither the formula nor the names. The form says it before the application
  is sent.
- **What an applicant typed is written as a text, never as a formula.** The declaration's link carries no
  access of its own: who may open it is the file's sharing, below.
- **The app asks Drive not to give what it stores the domain's own visibility** (`ignoreDefaultVisibility`),
  by which a new file may be open to everybody in the domain who has its link. Google doesn't say
  whether a shared drive honours it, so it was tried on one (log 0212): a filed declaration and a year's
  folder are open to the drive's members only, while a file stored without it was open to the domain. A file also inherits the sharing of the folder it is in, so the folders
  are shared with nobody beyond the drive's members.
- **An admission needs the group's member**, by the access rule, and the CSRF token; the administrator
  who connected the account cannot record one. Who recorded it is in the history until the application is
  deleted; the sheet has the day of the decision, not the person.
- **Nothing of an applicant is in the log or in Sentry**: a failed call is named by what was asked and by Google's
  code, never by its address or its answer.
- **A leak is ended in Google**: the account's access for the app is removed, or its password
  changed, and the administrator connects it again.

### Outbound calls

- **The mail service** gets the estate's signed envelope; every e-mail carries an idempotency key,
  so a retry after a lost answer is one message.
- **Text from a form is escaped wherever it lands**: pages through JSX, e-mails through
  `escapeHtml`. The reason of a decision goes through the server kit's `typedParagraphs`, which
  escapes it and only then writes its line breaks as HTML; `emailCard`, which it stands in, does not
  escape its paragraphs.

### Startup and configuration

As Publikace: production is the default, production never falls back, the host never starts the
app outside production on Fly, the fake app binds only to `127.0.0.1`, `.env` is never opened by
tools or agents, and the repository holds only fictional data on the `.test` domains.

## Accepted risks

- **The web's process holds Žádosti's secrets**, as it holds Publikace's (log 0084). Žádosti adds little
  to that reach: a secret that sends e-mail through a mail service that already caps and keys what it
  sends, and the key to the token of `zadosti.app@`, which reaches the members' register.
- **A request can carry a false name.** The code proves the address, not the person; the
  administrator decides.
- **The administrator can change who decides a kind**, including giving a group a kind they are
  not in themselves. It takes the deployment's own account, and every change is kept with its
  author.
- **An uncertain request page tells a signed-in person on the domain that a request ID exists.**
  The ID is a CUID nobody guesses, and the page shows nothing of the request.
- **The notice e-mail copies personal data into the administrator's inbox**, where the app's
  retention does not reach. It carries what a decision needs and a link; the message is the only
  free text in it. Its Reply-To is the contact address, which the code proved, so an answer
  reaches the person who asked and nobody a forged form named. A donation's notice, an enrolment's and an application's
  copy nothing.
- **What a person sends stays in mailboxes.** The confirmation in `dary@`, and the e-mail that ends a
  donation request in the Sent folder of `zadosti@`, with the contact address, the year and the
  reason, outlive the request. The first is the association's record of what it issued; the second
  is the price of sending from a mailbox, and it carries no name, account or date of birth unless
  the person writes one into the reason.
- **A deleted declaration is not overwritten on the disk.** The database overwrites its rows
  (`secure_delete`), but a file system only frees the file's space. Reading it would take the volume
  itself, which also holds the live ones.
- **A volume lost before a declaration is filed loses it.** Only the snapshots have it, so the
  applicant would have to send it again.
- **A restore older than the last snapshot loses the waiting donation requests, enrolments and applications for membership**, since
  the uploaded backups have none. The people ask again.

## Personal data

| Data                                                                                                                                                  | Whose                                                           | Why it is kept                                                                                 | Kept until                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Unverified request and its code hash                                                                                                                  | anyone who filled the form                                      | to confirm the code                                                                            | 24 hours                                                                                                                   |
| Waiting request: name, address, role, message                                                                                                         | applicants                                                      | the administrator's decision                                                                   | until decided                                                                                                              |
| Decided request, the reason                                                                                                                           | applicants                                                      | a later question _did I ask?_; the record of who decided                                       | 6 months after the decision (product decision 7)                                                                           |
| Waiting donation request: name, date of birth or company number, address, contact address, accounts, note                                             | donors                                                          | to find the payment and fill the confirmation in                                               | until decided, then deleted at once; 5 days more in the volume's snapshots                                                 |
| Enrolment: name, address, phone, what they would like to do; once decided the reason, or the roles and the name on the roster                         | people who want to join the newsroom                            | the editors-in-chief's decision, and to reach the person before it; then as an account request | until decided and 6 months more; 5 days more in the volume's snapshots; what the roster keeps is Publikace's               |
| Draft of an application for membership: name, date of birth, address, contact address, phone                                                          | whoever filled the form in                                      | to print the declaration and send it                                                           | 24 hours without the code, 30 days after it, or until the applicant deletes it; 5 days more in the volume's snapshots      |
| Application for membership: the same, and the signed declaration with a guardian's name and signature for a minor                                     | applicants and guardians                                        | the association's decision, then the record of members                                         | for good once admitted, otherwise until closed or 12 months from sending, or until an admission somebody began is finished |
| Administrators: address, when listed                                                                                                                  | administrators                                                  | the history of `ADMIN_EMAIL`                                                                   | for good: the deployment's account, one row per change                                                                     |
| People: address, name from Google, first seen                                                                                                         | everybody who signed in                                         | who decided, who acted, who changed Settings                                                   | while a request, an event, an unfinished admission, a change of Settings or a session names them                           |
| Changes of Settings: whose group, the old and the new one, or the app's account connected; who, when                                                  | the association                                                 | who could decide a kind when, and who connected the account                                    | for good                                                                                                                   |
| Outcome after the right code, or after the upload of an application for membership: address, waiting since, a donation's year, the application's code | applicants, donors                                              | to answer a send whose answer was lost                                                         | 1 hour; a donation's and an application's goes with its request if that is sooner                                          |
| Limit counters (IP address, contact address)                                                                                                          | anyone who filled the form                                      | the limits                                                                                     | 24 hours                                                                                                                   |
| The `zadosti_request`, `zadosti_donation`, `zadosti_enrolment` and `zadosti_membership` cookies, in the applicant's browser                           | the applicant                                                   | the token of the code step; then the address and the outcome                                   | 24 hours with the token, 30 days for a proved application for membership; 1 hour with the outcome                          |
| The app's account: its address, who connected it and when                                                                                             | the administrator                                               | whom to ask when it stops working                                                              | until another connection replaces it; the change of Settings stays                                                         |
| Sessions                                                                                                                                              | people who sign in, and the address of an account refused there | sign-in; the refused address for the sign-in page's sentence                                   | deleted after they expire (7 days)                                                                                         |

Each form says, above the button, who receives the data and for how long, as the estate's public
forms do; no separate privacy page. The enrolment's keeps to what somebody needs before sending: the
purpose, the 6 months, the name on the web and the roster's record. The 24 hours of an
unverified one, the snapshots' 5 days and what the roster holds are left to this document. The
donation's and the enrolment's also name `udaje@`, the association's address for questions about
personal data. The application for membership says all of it, since
what it takes is an identity: the 24 hours, the 30 days, the 12 months and what is kept after an
admission.
