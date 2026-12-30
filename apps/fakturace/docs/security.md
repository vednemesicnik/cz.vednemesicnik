# Security and privacy

What Fakturace protects, from whom, and how. Read it with [architecture.md](architecture.md).

**Status: before its first version.** In production every path answers 404 and nothing runs in the
background until #1956. Where Fakturace does what Publikace or Úkoly does, the control is theirs
([../../publikace/docs/security.md](../../publikace/docs/security.md),
[../../ukoly/docs/security.md](../../ukoly/docs/security.md)) and is only named here. **No path but the
sign-in answers a person without a session**; the favicon and the built styles and scripts
hold nothing of the association's.

## What is worth protecting

| Asset                                                                       | Why it matters                                                                               | Where it lives                                                    |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| The invoices, their numbers and the payments                                | the association's books: a changed amount or a second number is an accounting fault          | `invoices`, `payments`, `number_ledger`, `document_versions`      |
| The customers                                                               | names, addresses and e-mails, some of them of private people                                 | `customers`, and the copy in every invoice                        |
| The signatures and who signs for the association                            | an image of a person's hand on a document they are taken to have issued                      | `signatures`, `people`, `settings.signing_person_id`              |
| The right to send from the invoicing mailbox                                | an invoice with another account number, from the association's own address                   | `GAS_MAIL_SEND_SECRET`                                            |
| The refresh token of `fakturace.app@`                                       | reads and changes every spreadsheet that account can open: the accountant's sheet            | `app_account`, encrypted; its key is `TOKEN_KEY`                  |
| `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `TOKEN_KEY`, the scripts' secrets | forge a session, decrypt the token, ask about group membership, file, send, read the bounces | `.env` locally, `fly secrets` as `FAKTURACE_<name>` in production |

What the app does **not** hold is part of the design: no password, no Google token
of any account but its own `fakturace.app@`, no access to the documents on Drive or to the mailbox but
through the scripts, and none to the bank account.

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    EDITOR["Editor<br/>session cookie"]
  end
  subgraph App["One process"]
    APP["Fakturace<br/>createFakturace(environment)"]
    DB[("SQLite")]
  end
  subgraph Google["Google"]
    OAUTH["Google sign-in"]
    GM["Group-membership script"]
    SCRIPTS["Three signed scripts<br/>PDF, mail, bounces"]
    SHEETS["Sheets<br/>the accountant's sheet"]
  end
  ARES["Business register"]
  BUCKET["The host's bucket<br/>copies of the database"]
  EDITOR -- "session cookie, CSRF; /sign-in without one" --> APP
  APP --> DB
  APP -- "code + PKCE, userinfo" --> OAUTH
  APP -- "address, group, secret" --> GM
  APP -- "HMAC envelope" --> SCRIPTS
  APP -- "as fakturace.app@" --> SHEETS
  APP -- "IČO" --> ARES
  DB -- "the host's backup, nightly" --> BUCKET
```

## Threats and controls

### Who gets in

**Two rights, each asked on its own** (`app/auth/access.server.ts`). Both need an account on
`AUTHORIZED_DOMAIN`, by Google's `hd` and its verified address.

| Right         | Who has it                                                  | What it opens                                  |
| ------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| Member        | whoever is in one of the groups administrators added        | invoices, customers and one's own signature    |
| Administrator | an address on the list, `INITIAL_ADMIN_EMAIL` the first one | Nastavení: access, the bank account, the texts |

- **Neither brings the other.** An administrator in none of the groups sees no invoice, and a member who
  does not administer gets a 404 from every page of Nastavení.
- **An administrator always gets in**, also with no group set, with a wrong one and while the membership
  service does not answer. A mistyped group is mended in Nastavení and locks nobody out of them.
- **An unchecked group opens no invoice**, to somebody signed in and to an administrator too. A script
  that does not answer, one that answers nonsense and a group it does not know all mean that nobody can
  say. Such a request sees nothing and writes nothing. The session stays, so the next request asks again
  and an outage signs nobody out. The kit's last "yes" about somebody counts until it is 10 minutes old.
- **At a sign-in the script is asked anew**, whatever answer is kept, so a person just added gets in
  at once and one just removed does not. Only when it does not answer does a kept one still count.
- **On every request both are asked again**: the list of administrators from the database, so a right
  taken away ends at once, and the groups from answers the kit keeps for 10 minutes. Whoever has neither
  loses the app, their identity leaves the session, and the sign-in page names the refused address.
- **The server holds it, not a missing button.** `requireMember()` and `requireAdministrator()` stand on
  the routes, and `app/access.test.ts` walks the whole route map, so a new address without a guard
  fails there. A refusal is the same for an invoice that exists and for one that does not.
- **A write of Nastavení checks the administrator once more inside its transaction**, and changes only
  its own section of what is stored. Connecting the app's account is asked on the way to Google and on
  the way back instead, and only the one expected account is ever taken.
- **Nothing is issued by itself under somebody who has left.** A standing order asks about the person who
  signs for the association before it issues, with the script asked anew. In none of the groups, or
  unanswered for 24 hours, the invoice stays a draft (log 0244). A group the domain does not know
  counts as a no here, unlike at a sign-in, or a deleted group would hold the invoices up.
- **Nobody removes themselves or the last administrator**, also when two do it at once.
- **Every member may issue, send, cancel and write off**, and the history says who did what.

### Signing in

As the other apps, by the kit: Google's code flow with `state` and PKCE (S256), userinfo over the back
channel, `email_verified` and `hd` equal to `AUTHORIZED_DOMAIN`, and Fakturace's own Internal OAuth
client. A sign-in lasts 7 days from its start, fixed. The cookie is `HttpOnly`, `SameSite=Lax`,
`Secure` in production and for this host alone; its id changes at sign-in and at sign-out, and sign-out
is a `POST`. A request without a sign-in tries Google silently first (log 0171), never after a sign-out
here and at most once in 10 minutes.

The way back after a sign-in is a path of this app; any other address ends on `/`, which leads a member
to the invoices and an administrator outside the groups to Nastavení.

### A person is their address

A person is known by e-mail address alone (log 0230). **An address handed to a colleague hands on what
belongs to it**: the signature, the word their documents are issued under, the appointment to sign for
the association, the right of an administrator, the sign-ins still open and what the address did so far,
which the histories then show under the colleague's name. Before an address is handed
on, an administrator removes the signature, changes the appointment and takes the address off the list
of administrators, all in Nastavení, or the colleague's invoices carry the hand
of somebody else. Google ends no session here, so an open sign-in lasts to the end of its 7 days while
the address is in a group or on the list.

A session holds the address and the name; the rest is read from the person's row on every request, and
a session whose person has no row is nobody's.

### Who did what

**Whoever did something is stored as their row in `people`, never as a name**: in the history of an
invoice and in the versions of its document, on a customer and on a standing order. The screens call them
by the name Google gives now, with the address beside it only where two people have that name. A name
alone stands where there is nobody to link to: the scheduler, the old spreadsheet, and what is older than
the link. The name printed on an issued document is part of the document and does not follow a rename.

**Every change of Nastavení is recorded** in `settings_changes`: the field, the old and the new value,
who and when, in the transaction of the change itself. It covers the association's details, the bank
account, the invoicing, the texts of the e-mails, the units, who signs, somebody else's signature
removed, the administrators, the groups and the app's Google account when it is connected. An administrator reads it at `/settings/changes`, and nobody
can take a row off it. A person's own signature is not a setting and is not recorded there.

**Only an administrator starts a background job by hand**, since one of them issues real invoices, and
`job_starts` keeps who did.

### What an editor sends and what leaves

- **CSRF**: `Sec-Fetch-Site` or `Origin` against `APP_ORIGIN`, and a token in the session, on every form
  and on what the islands post.
- **Everything typed is text**: rendered through JSX into the page, the document and the e-mail.
- **The only file taken is a signature**: one PNG of 500 kB at most, judged by its first bytes and cut
  off while it is read. It is served to members only, and a browser asks for it anew every time
  (`no-cache` with an `ETag`), so on a shared computer nobody sees it after its person signed out.
- **The calls to Apps Script are signed**: `HMAC-SHA256(secret, timestamp.payload)`, with a secret for
  each script and only the Google scope that script needs. One leaked secret does not open the others:
  the script that files the documents cannot send, and the one that sends cannot read the mailbox. The
  membership script alone gets its secret in the body.
- **A write carries a key of its act**, so a repeated call sends no second e-mail and files no second
  document.
- **A document is never served as a page**: the type is the service's, `application/pdf`, with
  `X-Content-Type-Options: nosniff`, whatever the file on Drive is called. HTML comes from the fake app
  alone.
- **No customer and no consent in the request log**: the searches, the business register, the sign-in and
  the return of the app's account from Google lose their query there. `Referrer-Policy: same-origin` keeps an invoice's address from other sites.

### The app's Google account

As Žádosti ([../../zadosti/docs/security.md](../../zadosti/docs/security.md#the-apps-google-account)): only
an administrator connects it, with the CSRF token there and `state` and PKCE on the way back; only
`APP_ACCOUNT_EMAIL` with the whole permission is taken; the refresh token is encrypted with `TOKEN_KEY`
(AES-256-GCM), so a copy of the database holds nothing readable, and the access token stays in memory.

- **The scope is spreadsheets alone** (`auth/spreadsheets`), not Drive. It reaches every spreadsheet the
  account can open, so nothing but the accountant's sheet is shared with it for the app's sake. The
  script that files the PDFs runs as the same account under a permission of its own, which the app's
  token does not carry.
- **The account may edit the sheet, the accountant only read it.** Nothing in the sheet comes back into the app but
  the size of its tabs and the fingerprint of the last write.
- **What a customer is called is written as a text, never as a formula.**

### Startup and configuration

As Publikace: production is the default and never falls back, a missing variable refuses the start by
name, but for the sheet's ID and the script of the returned e-mails, which fail their own job, and the fakes are refused there. The fake app binds only to `127.0.0.1` and reads no `.env`.
`.env` is never opened by tools or agents, and the repository holds only fictional data
([AGENTS.md § Data rules](../AGENTS.md#data-rules)).

## Accepted risks

- **Up to 10 minutes after leaving the groups** a person is still in, as in Publikace.
- **An administrator who is a member changes the bank account alone**, and nobody confirms it. Who changed it, when and
  from which number stays in `settings_changes`.
- **One member can issue and send a wrong invoice alone.** The association is small and nobody signs
  off another's invoice; a wrong one is corrected or cancelled, never deleted, and the history stays.
- **The web's process holds Fakturace's secrets**, as it holds the other apps' (log 0084).
- **A deleted customer stays in the copies of the database**: in a nightly one for 35 days, in one taken
  each quarter or before a migration for 2 years. Their invoices stay for good anyway, and the books need
  a way back (log 0240). The copies are in the host's private bucket.
- **The accountant's sheet and the documents on Drive are read by whoever Drive shares them with.** The
  app sets no sharing and cannot take it back.

## Personal data

| Data                                                                                                                                                           | Whose                                  | Why it is kept                                    | Kept until                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A saved customer                                                                                                                                               | customers, some of them private people | to issue the next invoice                         | an editor deletes them                                                                                                                                                                               |
| An invoice with the customer's details                                                                                                                         | the same                               | the books                                         | for good; only a draft can be deleted                                                                                                                                                                |
| Where an e-mail went, and that it failed                                                                                                                       | the same                               | to know whether an invoice was delivered          | with the invoice                                                                                                                                                                                     |
| Address, name, signature, issuer's word                                                                                                                        | members, administrators                | who issued and changed a document                 | the night their last session ends, unless they set a signature or their word, sign for the association, administer the app or a history names them; a name and a signature on an issued invoice stay |
| The name of a signer a standing order could not issue under                                                                                                    | whoever signs for the association      | why the draft was not issued                      | with the invoice's history; in the record of the job's run 30 days                                                                                                                                   |
| An administrator's address, and who added it                                                                                                                   | administrators                         | who may change Nastavení                          | another administrator removes it; as who added somebody, while that one is on the list                                                                                                               |
| The app's account: its address, who connected it and when                                                                                                      | administrators                         | whom to ask when it stops working                 | another connection replaces it; the change of Nastavení stays for good                                                                                                                               |
| Who changed a setting or connected the app's account and when, and the address of an administrator, a signer, a group or whoever's signature was removed in it | administrators, members                | who changed the bank account, and who let whom in | for good                                                                                                                                                                                             |
| Who started a background job by hand: name and address                                                                                                         | administrators                         | the job's history names them                      | 30 days, then the job's next run deletes it; the last run without a fault stays until another one                                                                                                    |
| Sessions                                                                                                                                                       | members, administrators                | sign-in                                           | the night after they expire                                                                                                                                                                          |
| Copies of the database                                                                                                                                         | everybody above                        | the way back                                      | 35 days for a nightly one, 2 years for one of a quarter or a migration, 5 days for a snapshot of the volume                                                                                          |

The association is the controller. A customer's IČO goes to the public business register when an editor
asks for their details, and nothing else about them does.
