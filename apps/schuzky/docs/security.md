# Security and privacy

What Schůzky protects, from whom, and how. Read with [architecture.md](architecture.md) and
[google-workspace.md](google-workspace.md). Findings that changed the design are in
[review-2026-11-23.md](review-2026-11-23.md).

## What is worth protecting

| Asset                           | Why it matters                                                                                                                                                            | Where it lives                                                                                                                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Refresh token of `schuzky.app@` | reads the domain's free/busy, people and groups; reads and writes events in the calendars shared with the account, as far as each is shared, the association's among them | database, encrypted (`TOKEN_KEY` in `fly secrets`)                                                                                                                                                                                                               |
| Guest links                     | each one is a vote in someone's name                                                                                                                                      | a hash in the database; the link itself in the e-mail and, signed, in the guest's meeting cookie                                                                                                                                                                 |
| Open links                      | let a member join the meeting, and anybody send its form                                                                                                                  | in plain in the database, on the organiser's page of the meeting                                                                                                                                                                                                 |
| Free/busy of members            | shows when a person is busy; Workspace shares it inside the domain only                                                                                                   | never stored; read on demand, cached 10 minutes in memory                                                                                                                                                                                                        |
| The changes of Settings         | who could create meetings, who administered and where the meetings went when, and who decided it                                                                          | database (`settings_changes`), for good                                                                                                                                                                                                                          |
| Names and addresses of guests   | personal data of people outside the association                                                                                                                           | database, deleted with the last meeting they are invited to (12 months after it); the address shown in the app to the organiser alone, and in a confirmed meeting's event to everybody on the domain until the retention takes it off the event with its meeting |
| Mail service secret             | sends e-mail from the association's mailbox to any address                                                                                                                | `fly secrets`, signs requests (HMAC)                                                                                                                                                                                                                             |

## Trust boundaries

```mermaid
flowchart TB
  subgraph Internet
    G[Guest browser<br/>personal link]
    U[Domain user browser<br/>Google session]
  end
  subgraph Fly["Fly.io machine"]
    APP[Schůzky app<br/>Remix 3 + SQLite]
  end
  subgraph Google["Google Workspace"]
    OAUTH[Google sign-in<br/>Internal OAuth client]
    CAL[Calendar API]
    PEOPLE[People API]
    GROUPS[Cloud Identity Groups API]
    DIR["Membership script (GAS, admin@)"]
    MAIL["Mail service of schuzky@ (GAS)"]
  end
  ACC["Žádosti<br/>apps/zadosti"]
  PORTAL["Portál<br/>apps/portal"]
  G -- HTTPS, cookie for one meeting --> APP
  U -- HTTPS, session cookie --> APP
  U -- consent --> OAUTH
  APP -- ID token check, hd claim --> OAUTH
  APP -- OAuth token of schuzky.app@ --> CAL
  APP -- OAuth token of schuzky.app@ --> PEOPLE
  APP -- OAuth token of schuzky.app@ --> GROUPS
  APP -- "address, group, secret" --> DIR
  APP -- signed request --> MAIL
  APP -- signed request, a guest's address --> ACC
  PORTAL -- signed request, a member's address --> APP
```

Portál's question (`/api/v1/portal/waiting`) is the one path a server calls: proved by its
envelope, not by a session, and answered with counts, a day and a link to `/`, never a meeting's
title, dates, invitees or votes ([architecture.md § Portál](architecture.md#portál-the-intranet)).

## Threats and controls

### Guests and their links

- **A link is a bearer credential.** 32 random bytes, base64url, stored only as SHA-256. It is in
  a URL only on the way in (`/m/{key}/i/{token}`), which sets an `HttpOnly; Secure;
  SameSite=Lax` cookie for the path `/m/{key}` and redirects away, so it does not stay in
  history or reach the page's `Referer`.
- **The cookie holds the token, signed**, and every request checks it again against the hash,
  the revocation and the link's end, so a revoked or ended link closes its cookie too: the
  page answers 410 with its reason (the newer link when it was replaced) and forgets the cookie. A link that matches nothing
  leads to the meeting's choice card (`10c`), which names neither the meeting nor the invitees.
- **A link opens one meeting as one address.** No overview, no other meeting, no directory search.
- **Forwarded link.** Whoever has it votes as the invitee; the header says whose vote it is
  (`13b`) and the invitation says not to forward it. Accepted risk for a low-stakes vote.
- **Lost link.** _Poslat odkaz znovu_ (`10c`) answers the same for any address, sends only to an
  invited one, at most once per 5 minutes per address and meeting and 20 per hour per IP, and
  revokes the old link. Both limits count every well-formed address, invited or not, so neither the
  answer nor the limit's sentence tells who is invited. They are kept in `limit_events` as keys made
  by HMAC-SHA-256 under a key derived from the session secret, so no address or IP is stored and a
  copy of the database cannot be tried against every IP, and the IP is `Fly-Client-IP`, as in Žádosti:
  true only while Schůzky's DNS record is not proxied by Cloudflare, which
  `docs/_deploy-to-fly.md` § Schůzky requires. The new link's e-mail counts against the organiser's 300 a day, and one guest's link is sent again at most 3 times in 24
  hours, after which the answer is the same and nothing is sent: whoever knows a meeting and an
  address can neither fill the guest's inbox nor spend the organiser's day. The e-mail leaves after
  the answer, so an invited address does not answer slower than a stranger's.
- **The state of an account request is told only to its address.** Whether a request waits in Žádosti is
  asked and shown for a guest whose personal link proves the address, never for one a visitor of the
  open link typed, whose form would otherwise tell anybody who has asked for an account. A forwarded
  link shows it too, with the same risk as the vote. The address travels in the signed body of the
  call, over `https` in production, and is in no URL, log line or error report; the link to Žádosti
  carries only `?from=schuzky` (`/form/account?from=schuzky`).
- **Expiry.** End of the confirmed date, or 14 days after cancellation or after the last proposed
  date. It is not stored: the link's row holds only its hash, creation and revocation, and the
  expiry is derived from the meeting when the link is opened, so a confirmation, a cancellation or
  moved dates change it with nothing to keep in step. A cancelled meeting counts its 14 days from
  the stored time of the cancellation; one the app cancelled by itself has none, since its links ended
  14 days after the last proposed date already.

### The open link

- **The key is kept in plain**, as Publikace's `links.key`: 32 random bytes, base64url, in
  `open_links.key`, so the organiser can copy it again (`17b`). It is made to be posted in a chat;
  holding it lets a signed-in domain user join the meeting, and lets anybody send the visitor's
  form, which only e-mails the address they name: nothing counts without that e-mail.
- **One link holds at a time.** A partial unique index keeps one unrevoked row per meeting, and a
  new link revokes the previous one in the same transaction. The dialogs' forms name the link they
  replace or turn off, so a second tab writes nothing and gets a toast (`17b`). A link that leaked
  is issued again or turned off. Only the organiser reaches the dialogs, and only while voting.
- **A member's join** needs the Google sign-in: the visitor's form offers it, with the link in
  `redirectTo`. The 60 invitees are counted in the transaction that adds them; a full meeting
  answers 409 with its card.
- **What a visitor can make the app send** is one fixed template (`17f`), whose only variable text
  is what the organiser wrote (the title, the organiser's name) and the link. Nothing typed into the
  form reaches the e-mail, not even the name.
- **Limits**, a budget of their own that does not spend the organiser's 300: one confirmation
  e-mail per address per meeting every 5 minutes, counted from `pending_votes` (replaced rows
  count, those a removal deleted do not); 100 a Prague day per meeting, counted from `notices` of the kind `vote-confirmation`;
  both in the transaction that writes the pending row. And 20 sends an hour per client IP, in
  `limit_events` (`open-client`, the key an HMAC), since `notices` holds no IP. The same sentence
  answers every address.
- **Bots** meet the honeypot Žádosti's form has (`packages/server-kit/form-stamp.server.ts`, signed
  for this form alone): a filled one, or a form sent under a second after it was drawn, answers
  as sent and records and sends nothing. Every page runs `cop()` and carries a CSRF token, so the
  POST needs both.
- **Nothing tells who is invited**: the same card, the same e-mail and the same limits for every
  address. Only the mailbox's owner, who knows already, learns more by clicking.
- **Removal (`17h`)** is the organiser's alone, of an invitee who came through the open link, and
  only while voting runs; the action lets only the organiser through, and the store checks the
  other two in the transaction that deletes the row. The
  removed person's guest links go with the row, so their meeting cookie stops opening the meeting.
  Their address's pending votes for the meeting are deleted with it, confirmed or not, so a
  confirmation e-mail they still hold is an unknown link, which leads to the choice card (`10c`) and
  cannot add them back. A vote they sent from another address and replaced (_Zadat jinou adresu_)
  is tied to them by nothing and goes with the nightly retention.
- **A pending vote's id is a CUID no row is given again**, as a date's is. The visitor's session
  names the row by it for _Poslat znovu_ and _Zadat jinou adresu_ (`17e`), so after a deletion it
  reaches no other visitor's vote.
- **The confirmation token** is a personal link's: 32 random bytes, stored as SHA-256, out of the
  address bar on its first use. **`confirm` stands beside the read-only `resolve`**, and only the
  personal link's handler calls it; the meeting cookie never does, or an invitee removed in `17h`
  would come back through their cookie. In one transaction it looks the hash up in `guest_links`
  first (a double click or a scanner racing the person gets the meeting), then records the vote,
  adds the person only when new and gives a guest without a name the typed one (a name is never
  overwritten: the e-mail never showed the typed one) and the invitee when new, marks the row confirmed and, for a guest, keeps the hash as their
  personal link. A confirmed row never writes again; a replaced row's link gets `10c` with the
  newer-link reason; a link turned off or replaced, voting over or a new address past 60 invitees
  gets the `17g` card, which adds that the vote did not count. Once the retention has deleted the row (§ Personal data), the link is unknown and leads to the choice card (`10c`). For a domain address the vote is
  recorded when the link is opened, before the Google sign-in: opening it proves the address, since
  only that mailbox received it, and the sign-in that follows, with the meeting, never the token, in
  `redirectTo`, is how a domain user sees the meeting, never a second proof of the vote.
- **A link scanner** that follows _Potvrdit hlas_ confirms the vote. It is the mailbox owner's
  scanner, so no stranger gains from it.
- **Answers.** A key that matches nothing leads to the choice card (`10c`), as a guest link does;
  a link turned off or replaced, a meeting past voting, past or cancelled answers 410 with its card
  (`17g`). An invitee, or a browser whose meeting cookie still holds its link, goes to the meeting; a cookie
  whose link no longer holds counts for nothing here and is forgotten. The answers
  carry `Cache-Control: no-store` and `Referrer-Policy: same-origin`: no other site learns the
  key from a `Referer`, and the pages' own forms keep their `Origin`, which Safari sends as
  `null` under `no-referrer`, and `csrf()` refuses (#1488).
- **The request log** writes `/m/{key}/o/…`, and `/sign-in` and `/sign-in/google` without their
  query, whose `redirectTo` carries the link through the sign-in. Sentry gets the link without its
  token too ([architecture.md](architecture.md#the-stack)).
- **Votes are hidden by default** while the link is on (`product.md` § Votes and what stands in
  for one). When the organiser shows them, a visitor sees no guest's address, as no invitee but
  the organiser does (§ Personal data): a guest whose name the app does not know yet stands as
  _Host_. A member without a name stands as their address on the domain, the association's own.
- **One browser, one row to replace.** _Poslat znovu_ and a send from _Zadat jinou adresu_ replace
  the row this browser sent last, whose id stays in its session; a send from the form opened
  empty again replaces only a row for the same address, so a second person on the same device
  never voids the first one's link.
- **An account off the domain**, from the form's sign-in line, comes back to the form with `10a`'s
  sentence, and the form's way to vote stays open.
- **The calendar event** of a meeting that had an open link, revoked or not, sets
  `guestsCanSeeOtherGuests = false`, since its invitees may not know each other. It hides the guests
  from each other only: everybody on the domain still sees them in the association's calendar (tried,
  #1450), which the form says above its button.

### Domain users

- **Sign-in** through the Internal OAuth client of the Workspace; the server checks the ID token's
  signature, audience, `email_verified` and the `hd` claim against `AUTHORIZED_DOMAIN`. The `hd`
  request parameter is only a hint.
- **Session** 7 days from sign-in, fixed, as in Publikace and Žádosti (`10a`, decided 5 Dec 2026).
  Activity does not extend it; signing in again after an expiry is one choice in Google's
  account chooser. A nightly job deletes expired sessions, as in Žádosti, and the people
  no session, no change of Settings and no administrator names. A session whose person is gone is nobody's.
- **Silent sign-in.** A request that needs a sign-in and has none goes to Google first with
  `prompt=none` and `hd`, through the same client and the same checks: while the browser holds one
  Google session on the domain, the person is let in after a redirect. The request that finds the
  sign-in expired goes to the sign-in screen with that message, and only a later one may sign in
  silently. None is made in the 7 days after a sign-out here, until a sign-in by choice, and at most
  one in 10 minutes; both are kept by one signed `HttpOnly` cookie, `schuzky_choose_account`. Every
  other answer, Google's or the app's own refusal, ends on the sign-in screen without a message, and
  an answer other than Google's four that only ask for a choice writes a log line. A guest's meeting
  page, which offers a sign-in or a vote as a guest, stays a choice.
- **A suspended or deleted account keeps its session until it ends**, at most 7 days: it still
  sees its meetings, votes and sees the other invitees' _volno_ and _obsazeno_, which Google would
  no longer show it. Accepted: no directory lookup of every account is worth that week, and
  organising is asked again every 10 minutes (review finding S-03).
- **Who may organise** is a list of groups in Settings (`16a`), checked through
  `SCRIPT__Auth__Group_Membership` at every sign-in and then when a page asks. The answers are the
  server kit's, kept in the process and never in the session: a yes or a no for 10 minutes from when
  it was asked, asked again in the background from 5 on, so a page waits only after a longer pause;
  a "don't know", which counts as no, for 1 minute, and never in place of a yes or a no that still
  holds. A group taken off the list, or added to it, counts from the next request.
- **Every change of Settings is recorded** in `settings_changes`: an administrator, an organiser group
  or a group to invite added or removed, another calendar picked, the app's account connected, with the
  old and the new value, who and when, in the transaction of the change itself. A refused change and a
  save that changes nothing leave no row, nor does what nobody did in Settings: a calendar renamed in
  Google, an account Google disconnected, the first administrator from `INITIAL_ADMIN_EMAIL`. An
  administrator reads it at `/settings/changes`, anybody else is sent away as from all of Settings, and
  nothing in the app deletes it. A guest never changes Settings, so none is in it.
- **Seeing a meeting** requires being its organiser or an invitee. A domain user who is not invited
  sees the title and the organiser's name, nothing else (`10c`).
- **`/manual` is open to anybody**: a static page with screenshots of fictional data, served above
  the session, so it sets no cookie and reads nothing from the database. It answers `noindex`, so a search
  engine leaves it out.
- **CSRF**: session-backed token on every form, as in Publikace. Guests' forms carry the same
  token, in the anonymous session the browser holds beside the meeting cookie; the action acts
  only for the invitee the meeting cookie names, and a form whose token was lost goes back to the
  meeting's page.

### The app as a mailer

Any organiser can make the app send e-mail with their own title and name to any address; the
description reaches a mailbox only in the calendar event's invitation, which Google sends. That
makes Schůzky a possible phishing relay from the association's mailbox (review finding S-01).

- Title one line, max 120 characters; description plain text, max 1 000 characters, no links
  turned into anchors; both escaped in HTML.
- An address at most 254 characters, checked before its shape.
- At most 60 invitees per meeting, 10 meetings created and 300 app e-mails per organiser per day.
  The app counts them on the server: characters as a person counts them (code points, a line break
  sent as CRLF counted once); invitees after every group is expanded and every address
  deduplicated, the organiser included; the day as the calendar day in Prague. Every e-mail the app
  asks for is a row in `notices`, written in the same transaction as the meeting, so two saves
  sent at once cannot both slip under the cap; a refused save stores nothing and sends nothing.
- _Připomenout_ goes at most once in 24 hours per meeting and counts in the organiser's 300; when
  the reminder would not fit, nothing is sent. A guest's reminder carries a new personal link and
  revokes none, so the invitation's link keeps working (`14j`). A removal (`17h`) deletes the
  removed person's notices with them: the day's count gives those e-mails back, and a reminder that
  went only to removed people no longer holds the 24 hours. A reminder reaches at most 60 people,
  and getting the count or the 24 hours back again needs the removed people to join through the
  link again themselves.
- E-mails about changed dates (one per save and voter) and the invitations of people added later
  count in the organiser's 300 too. A save or an invitation that would not fit is refused whole and
  sends nothing, so an edit repeated in a loop stops at the same cap. Only the organiser opens or
  sends either form, and inviting also takes the right to create a meeting as it stands then:
  somebody who left every organiser group edits and confirms their meeting, and invites nobody
  new.
- **A cancellation goes past the 300.** Refusing it would leave people coming to a meeting that does
  not take place. It is bounded by the meeting instead: cancelling is final, so a meeting sends it
  once, to at most 59 people, and only to people already invited. Its e-mails count in the day's
  300, so everything else the organiser sends stops sooner.
- **So do the app's e-mails to guests about a confirmed meeting** (log 0254), since a refusal would leave
  a guest with a wrong date. An organiser who keeps changing the date or the place can repeat them, as
  they can Google's: always to the same guests, at most 59 and already invited. They carry the title, the
  date and the place, never the description, a vote or anybody else's address.
- **Google's own e-mails are outside the 300.** An invitation, a changed date, a changed title,
  description or place and a deleted event are e-mailed by Google Calendar, and the app neither counts
  nor limits them, so an organiser can repeat a new text to their guests by saving again and again.
  That is accepted: the event's guests are the meeting's invitees, at most 60, each let in under the
  limits above, so a loop reaches nobody new; the app invites nobody to a confirmed meeting; and every
  organiser was in an organiser group when they created it (log 0139). In Google Calendar a guest may
  invite others to the event, since the app leaves Google's default on. Google writes to them, and the
  app, which does not know them, does not.
- The open link's vote confirmations are a budget of their own, left out of the organiser's 300:
  100 a day per meeting, one per address every 5 minutes and 20 sends an hour per client IP
  (§ The open link).
- An e-mail to an invitee names the organiser in the first sentence and sets `Reply-To` to them, so a
  recipient knows who wrote it. The app's own two e-mails to the organiser do neither.
- **The app's own reminders** go to the meeting's invitees and its organiser alone, at most once in 24
  hours to each voter, and count in the organiser's 300. The voters' reminder is refused whole when it
  would not fit; the organiser's choice of a date and the warning before a cancellation are never held
  back, at most one a day per meeting. Nothing anybody opens or types sets them off: only the clock
  and an administrator's _Spustit teď_, and a second run sends only what nobody confirmed.
- **The app renders its e-mails and signs them to the mail service of `schuzky@`** (log 0145). Whoever
  holds that key can send anything from the mailbox to anybody, as with Žádosti's, and the limits above
  are checked in the app alone. Accepted: a script between them would render what the same app hands
  it, under a key kept in the same place. The mailbox is Schůzky's own, so its reputation and its daily
  quota are all a misuse can spend.

### The app's account

- **An administrator connects it**, and the app accepts one address, `APP_ACCOUNT_EMAIL`, vouched for
  by Google. The role is asked on the way to Google and on the way back, the form carries the CSRF
  token and the return its `state`, so nobody can bring an administrator's browser back with an
  account or a consent of their own.
- **The refresh token is encrypted at rest** with `TOKEN_KEY` (AES-256-GCM), so a copy of the database
  carries no access. It leaves the store only for the exchange with Google, and no page, log or
  address holds it. A changed `TOKEN_KEY` disconnects the account.
- **The callback's query is left out of the request log**, and a refusal, which can name an account,
  travels in the session.
- **The scopes are not what keeps people's events unread.** `calendar.events` reaches every calendar
  the account can see, and no narrower scope writes into a calendar shared with it
  (`google-workspace.md` § The app account's scopes). Colleagues share their calendars with each other in full by the
  domain's default, which is meant: within the association such things are no secret. So this account,
  like any colleague, could read the events of everybody who has not narrowed their own sharing. **What keeps them unread is
  that the app never asks** (§ Calendar data), and the token is guarded accordingly.

### Calendar data

- **Free/busy only, for people's calendars.** The app asks `freeBusy` and never reads a person's
  events. It stays in the process's memory for 10 minutes, as the busy times of one person and month,
  and goes into no e-mail, which would keep it;
  it is in no table, session or log.
- **Of calendars, only those shared with the account.** To let an administrator pick the association's,
  the app reads their names, descriptions, the account's right to each and whether Meet is allowed. A
  calendar whose id is an address on the domain is somebody's own: it is left out, never offered and
  never shown, however it is shared. The one exception is the calendar of `schuzky@`, the app's own
  mailbox, which belongs to no person (log 0253). The id and the name of the picked one are stored, also with each event in it, and whether it has Meet; the rest stays
  in the process's memory until the next reading, and no log line names a calendar.
- **Its own events only.** The app reads only the events it made in the association's calendar, by
  their ids; whether the calendar is still shared is asked without an event in the answer. It keeps
  their time, `etag` and links, and the changes of their texts the organiser asked for. It reads them when an invitee or the organiser opens the meeting,
  never for somebody who only holds the meeting's key. Twelve months after a past meeting the
  retention reads the event's guests and description without keeping them, and patches the
  description and every guest outside the domain off it with `sendUpdates=none` before the meeting goes (log 0155);
  a cancelled meeting's event goes at the cancellation, of which Google tells the guests
  (§ Personal data).
- **Inside the domain only.** The calendar estimate (_volno_, _obsazeno_) is shown to the organiser
  and to invitees on the domain; a guest never sees it (review finding P-04). Whoever is not
  signed in is a guest here whatever their address, also on a personal link to a member's row, and
  the calendar is not asked for their page at all, so nothing of it can leak through the page or the
  time it takes. A signed-in member who joins through the open link is invited from then on, like
  anybody else on the domain.
- **The forms' questions** (`POST /new/availability`, `POST /m/{key}/availability`) are answered to an
  organiser, about a meeting that exists to its own organiser alone, and only while it votes. The
  addresses travel in the body, so no log or URL holds them; one off the domain is counted and never
  asked about. One question takes at most 60 people and 30 dates. An organiser can ask about anybody
  on the domain without inviting them: they could open the same calendar in Google (`product.md`
  § Votes and what stands in for one).
- **Events** carry title, description, place, Meet link, invitees' addresses and a link back to the
  meeting. Never votes, nor the name a guest gave the app.
- **Everybody on the domain sees an event's guests.** The association's calendar is shared with the
  domain in full, so each member sees every guest's address and answer there, invited or not (tried,
  #1450). That is kept: the members are the association's own people, and the colleagues' overview is
  why the calendar is shared. The confirmation says the event is seen on the domain, and the open link's
  form tells a visitor who sees the address and from when. The other guests of an ordinary meeting see
  each other in Google's invitation; one with an open link hides them.
- **No person's token.** The app writes events only as `schuzky.app@` and only into the
  association's calendar. It asks nobody for access to their calendar and stores no token of theirs (log 0141).

### Directory

- The invitee search offers people on the domain (minus the app accounts) and only the groups on
  the allow-list in Settings (`16a`), so private or technical groups never show. The app
  reads groups as an ordinary user, so a group that hides its members from the domain cannot be
  invited and Schůzky never gives its membership away (log 0148). The Groups API
  call is made by the app, so the allow-list is enforced by the app before anything is returned,
  and a save refuses a group not on it, whatever the form sent: an address on the domain that the
  directory names as nobody is asked for as a group, so a group's address typed as a person is
  still a group. An address that is neither somebody nor a group that can be read is refused, and
  the sentence does not say which it is, because the app does not know. While the directory does
  not answer, a typed address is saved as it is, unless it is on the allow-list and so a group's. The
  list is a table of its own (`invitable_groups`): only an administrator adds to it and removes from
  it, in Settings, every group in it was read in full when it was added, and a search keeps its
  groups' names as Google has them now.
- The names and addresses of the domain's people, which everybody on the domain can look up in
  Google, are kept in memory and read again after 10 minutes. They are never stored, and no log line names
  a person, a group or a query.
- The search's text is a name somebody typed: the request log leaves its query out.
- Search needs a session of a user who may organise; a guest never reaches it.

## Personal data

| Data                                                                                                                                | Purpose                                                                                                                                                                                                         | Kept                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who signed in: e-mail, name (from Google), when first                                                                               | sign-in, Settings (the e-mail and the name of an administrator), the name of a meeting's organiser, whether an address the directory does not name may be invited, Portál's question of what waits for somebody | while a session, a change of Settings or the list of administrators names them, who added one included; the nightly session sweep deletes the rest                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Administrators: e-mail, who added them and when                                                                                     | who may change Settings                                                                                                                                                                                         | until they are removed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Changes of Settings: an administrator's or a group's address, the calendar's name and ID, the app's account, old and new, who, when | who could create meetings and administer, and where the meetings went, when                                                                                                                                     | for good                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Invited from the domain: e-mail, name (from Google)                                                                                 | the invitee list, the name of the organiser                                                                                                                                                                     | with the last meeting they are invited to, as a guest's (next row)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Guest: e-mail, name                                                                                                                 | invitation, vote, the name shown to other invitees; the address to the organiser in the app, and in a confirmed meeting's event to the domain                                                                   | with the last meeting they are invited to, which goes 12 months after it ended or was cancelled, later while its event cannot be stripped of the guests (row below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A confirmed meeting's event: texts, guests' addresses and answers                                                                   | the meeting in the calendar, Google's invitations; a past one's, the association's record of when it met and whom from the domain it invited                                                                    | a cancelled meeting's goes with the cancellation. A past one's stays in Google Calendar: the night its meeting reaches 12 months, the retention takes every guest outside the domain and the description off it, without an e-mail to anybody, before it deletes the meeting (log 0155). The title, time, place, Meet link, organiser and invitees on the domain stay: the association's own accounts, and a past event's Meet admits somebody from outside only on a member's approval. While the calendar does not answer, the event has changed since it was read, or the patch is refused or unanswered, the meeting stays with all its data and the run fails, so an administrator sees it; a calendar deleted for good or never shared again keeps its meetings until somebody acts |
| Changes of a confirmed meeting's texts                                                                                              | knowing the app's own change after a lost answer                                                                                                                                                                | until it is known how the change ended; one nobody knows the end of goes with its meeting (row above)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Votes                                                                                                                               | finding a date                                                                                                                                                                                                  | with their meeting, 12 months after it ended or was cancelled, later while its event cannot be stripped of the guests (the event's row)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Notices: the e-mails asked for, organiser, invitee; for an e-mail about a confirmed meeting, the date and the place it told a guest | the daily limit, a failed invitation, whether a reminder is still due; what a guest is told next, and which addresses the organiser is shown because an e-mail did not reach them                               | with their meeting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Pending votes: address, name, choices, token hash                                                                                   | a visitor's vote until the address confirms                                                                                                                                                                     | while it can still be confirmed (voting runs or can be extended, its open link holds, no newer row); then, a week after it was sent at the earliest, the nightly retention deletes it; until then its link says that the vote did not count. A confirmed one stays while its address is invited to the meeting, at most as long as the meeting; the nightly retention deletes one whose address is not. The removal (`17h`) deletes both kinds at once                                                                                                                                                                                                                                                                                                                                    |
| The visitor's address in their browser's session                                                                                    | _Poslat znovu_ and _Zadat jinou adresu_ (`17e`)                                                                                                                                                                 | with the session, at most its 7 days                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Limit counters: hashed address and IP                                                                                               | the limits of _Poslat odkaz znovu_ and of the open link's form                                                                                                                                                  | counted for an hour, then the hourly sweep deletes them (at most two hours)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Who started a background job by hand: e-mail, name                                                                                  | the job's history in Settings                                                                                                                                                                                   | 30 days, then the job's next run deletes it (at most 31 days while the job runs); with the job's last run without an error until a newer one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Who connected the app's account: e-mail                                                                                             | knowing who gave the app its access                                                                                                                                                                             | until the account is connected again, whatever becomes of that administrator                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A request's state in Žádosti                                                                                                        | the status in place of the nudge (`13d`)                                                                                                                                                                        | not stored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| When a guest put the nudge away                                                                                                     | not showing it again in that meeting                                                                                                                                                                            | with their meeting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Names and addresses of the domain's people                                                                                          | finding and naming invitees                                                                                                                                                                                     | not stored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Free/busy                                                                                                                           | the calendar estimate                                                                                                                                                                                           | not stored                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Logs                                                                                                                                | operations                                                                                                                                                                                                      | 30 days, no tokens (a guest's link is written `/m/{key}/i/…`, an open link `/m/{key}/o/…`, the sign-in pages without their query), e-mails masked as in `Toolkit.maskEmail`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

The association is the controller. Every e-mail to a guest says in its footer when the
meeting, the votes, the name and the address are deleted (`app/mail/retention-lines.ts`); a visitor is told above the open
link's button, with no checkbox, as the web's and Žádosti's public forms do, and there and in the
confirmation e-mail that the deletion is the app's: an address on the domain stays on a past
meeting's event.

## Secrets

| Secret                                                     | Where                                            |
| ---------------------------------------------------------- | ------------------------------------------------ |
| Google OAuth client ID and secret                          | `fly secrets`                                    |
| `TOKEN_KEY` (encrypts the app account's refresh token)     | `fly secrets`                                    |
| `SESSION_SECRET`                                           | `fly secrets`                                    |
| Secret of the membership script (sent in the body)         | `fly secrets` and the script's Script Properties |
| Signing key of the mail service                            | `fly secrets` and the script's Script Properties |
| `ZADOSTI_STATUS_SECRET` (signs the status call to Žádosti) | `fly secrets` of both apps, the same value       |
| `SOURCE_SECRET_PORTAL` (proves Portál's question)          | `fly secrets` of both apps, the same value       |

Never in git, never in `.env.example` with a value, never in a log line.

The membership script answers about any group of the domain, so a leaked secret could ask about each,
one address and one group at a time, but could list neither groups nor members; the remedy is a new
secret in the script and in every app that calls it.
