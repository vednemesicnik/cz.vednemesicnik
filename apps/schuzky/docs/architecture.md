# Architecture

How Schůzky is built and how it talks to Google and to the association's other apps. The
rules behind it: [product.md](product.md), [security.md](security.md),
[google-workspace.md](google-workspace.md).

## Context

```mermaid
flowchart LR
  subgraph People
    DU[Domain user]
    GU[Guest]
    AD[Administrator]
  end
  subgraph Fly["Fly.io"]
    APP["Schůzky<br/>Remix 3, Node 26, SQLite"]
    ACC["Žádosti<br/>apps/zadosti"]
    PORTAL["Portál<br/>apps/portal"]
  end
  subgraph Google["Google Workspace"]
    OID[Google sign-in<br/>Internal OAuth client]
    CAL[Calendar API]
    PPL[People API]
    CIG[Cloud Identity<br/>Groups API]
    GM["SCRIPT__Auth__Group_Membership<br/>(admin@)"]
    MS["SCRIPT__Mail__Send<br/>(schuzky@)"]
  end
  DU -- browser --> APP
  GU -- personal link --> APP
  AD -- Settings --> APP
  APP --> OID
  APP -- schuzky.app@ --> CAL
  APP -- schuzky.app@ --> PPL
  APP -- schuzky.app@ --> CIG
  APP -- "address, group, secret" --> GM
  APP -- signed --> MS
  APP -. link, signed status call .-> ACC
  PORTAL -. signed question .-> APP
```

## The stack

The same as Publikace and Žádosti, so that Schůzky runs behind the host of the
`cz.vednemesicnik` monorepo (`apps/schuzky`) as they do:

- **Remix 3** server rendering, Node 26 (`Temporal`, `node:sqlite`, TypeScript stripping).
- **SQLite** on a Fly.io volume, migrations applied on start, the same `remix db` layout and
  backup as Publikace.
- **Design system** and the generic components from `@vednemesicnik/ui` (`packages/ui`), as in
  Publikace and Žádosti.
- **A page change that waits or fails is said on every page**, a guest's included, by the package's
  islands (log 0178): after 300 ms a line runs along the window's top, unless the button carries its own
  wait (`PendingSubmit`), and one that gets no answer is a toast, or a Callout in the dialog that
  stands over the page. The forms that carry a written text load a whole page, so the browser shows
  their wait and its step back finds the text.
- **The server code the Remix apps share** from `@vednemesicnik/server-kit`
  (`packages/server-kit`): the asset server, the database's opening and migrating, the
  environment rule, the release gate, the Google sign-in and its sessions, the account the app works
  as with its token, and the client of the membership script. Schůzky keeps only its defaults and its policy.
- **Background jobs in the app process**: every minute the app starts the jobs whose time has come
  (§ Background jobs). No job needs Apps Script triggers.
- **`createSchuzky(environment, { reportError })`** in `app/schuzky.server.ts` is the whole app as
  `{ fetch, close }`; it owns no process and refuses a misconfiguration before anything is opened.
  `server.ts` is the host for working on the app alone.
- **Production**: `schuzky.vednemesicnik.cz`, one more host behind the front server in the Fly app
  `cz-vednemesicnik`, in the same process as the other applications
  (`docs/_deploy-to-fly.md` § Schůzky):
  - its variables are `SCHUZKY_<name>`, handed over without the prefix by the host's one rule for
    every app (`server/app-environment.ts`), with the host's own `NODE_ENV`; on Fly anything but
    `production` is refused;
  - only its start fails alone: a refused configuration leaves its host answering 503, and the
    other apps keep serving;
  - its errors reach Sentry through the host's `reportError` (`server/report-app-error.ts`),
    tagged `app: schuzky`; `app/host-contract.test.ts` holds `createSchuzky` to the shape the host
    loads;
  - the token of a guest's and of an open link reaches neither the request log nor Sentry, which
    both leave the machine: `/m/{key}/i/{token}` and `/m/{key}/o/{token}` are written with `…` for
    the token, a percent-encoded `m`, `i` or `o` included. The log cuts it with
    `withoutLinkToken()` (`app/meetings/links.ts`), and the host's scrubber cuts it out of an
    event's address, `Referer`, transaction name and breadcrumbs
    (`apps/web/app/utils/sentry/scrub-sentry-event.ts`). Each has its own list of links, because
    the scrubber runs ahead of the apps, so a new link with a token in its path goes into both.
    Sentry also keeps the process's log lines as breadcrumbs, which the scrubber does not read: a
    line written elsewhere must not name a token. The meeting's own key alone lets nobody in and
    stays in both;
  - its database is `/data/schuzky.sqlite`, beside the others, and the host's backup copies it too;
  - its DNS record is not proxied by Cloudflare, so that `Fly-Client-IP` is the visitor's address
    for the per-IP limits;
  - the image knows which version it runs: the deploy bakes in the tag Schůzky's merge gets, or
    its newest one, as `SCHUZKY_VERSION`, beside the short commit as `SCHUZKY_COMMIT`, which the
    panel's foot shows and every error sent to Sentry carries.

## Identities

| Identity                                                                        | Used for                                                                 | Never used for                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------- |
| The signed-in domain user                                                       | proving who they are (ID token)                                          | any Google API call                   |
| `schuzky.app@vednemesicnik.cz`                                                  | free/busy, people and group search, events in the association's calendar | mail, Drive, a person's own calendar  |
| `admin@` (through the membership script)                                        | group membership checks                                                  | — the app never holds its credentials |
| The sending mailbox `schuzky@` (through its mail service, `SCRIPT__Mail__Send`) | the app's own e-mails; its calendar is the association's (log 0253)      | — the app never holds its credentials |

## Data model

```mermaid
erDiagram
  PERSON ||--o{ SESSION : has
  PERSON |o--o| ADMINISTRATOR : "by address"
  PERSON ||--o{ SETTINGS_CHANGE : made
  INVITED_PERSON ||--o{ MEETING : organises
  MEETING ||--|{ SLOT : proposes
  MEETING ||--|{ INVITEE : invites
  INVITEE ||--o{ VOTE : casts
  SLOT ||--o{ VOTE : receives
  INVITEE |o--o| GUEST_LINK : "guest only"
  MEETING |o--o| CALENDAR_EVENT : "when confirmed"
  CALENDAR_EVENT ||--o{ EVENT_DETAIL_CHANGE : "asked for"
  MEETING ||--o{ OPEN_LINK : "shares, one unrevoked"
  INVITEE }o--|| INVITED_PERSON : "is"
  MEETING ||--o{ NOTICE : "e-mails"
  INVITEE |o--o{ NOTICE : receives
  OPEN_LINK ||--o{ PENDING_VOTE : "sent through"
  JOB_RUN |o--o| JOB_START : "by hand only"
  JOB_RUN {
    text id PK
    text job "session-sweep, limit-sweep"
    text run_key UK
    instant started_at
    int interval_minutes
    instant finished_at "null while it runs"
    text outcome "ok, failed"
    text error_text
    text summary
  }
  JOB_START {
    text id PK
    text job
    text start_key UK
    text requested_by_email
    text requested_by_name
    instant requested_at
    text run_key "the run it started"
    instant failed_at
  }
  LIMIT_EVENT {
    text id PK
    text kind "link-address, link-client, open-client"
    text key "HMAC-SHA-256 of the address or IP"
    instant at
  }
  PERSON {
    text id PK
    text email UK
    text display_name "as Google gave it at the latest sign-in"
    instant first_seen_at
  }
  ADMINISTRATOR {
    text id PK
    text email UK
    text added_by "null for the first and where it is not known"
    instant added_at
  }
  ORGANISER_GROUP {
    text id PK
    text email UK
    text name
    instant added_at
  }
  SESSION {
    text id PK
    text email FK
    instant expires_at
  }
  MEETING {
    text key PK
    text organiser_email FK
    text title
    text description
    text place
    int duration_min
    bool meet
    bool votes_visible
    plain_date deadline "Europe/Prague"
    text state "voting, pick, confirmed, cancelled, past"
    instant created_at
    instant cancelled_at "null in every other state"
    bool is_abandoned "cancelled by the app, not its organiser"
    bool has_guest_news "guests outside the domain may have something to be told"
    text submission_key "unique per organiser"
  }
  SLOT {
    text id PK
    text meeting_key FK
    plain_datetime starts_at "Europe/Prague"
  }
  INVITED_PERSON {
    text email PK
    text name "null for a guest until they give it"
    text kind "domain, guest"
  }
  INVITEE {
    text id PK
    text meeting_key FK
    text email FK
    text via_group
    text arrived_via "invitation, open-link"
    instant voted_at
    instant prompt_dismissed_at
  }
  VOTE {
    text invitee_id FK
    text slot_id FK
    text value "yes, maybe, no"
  }
  GUEST_LINK {
    text id PK
    text invitee_id FK
    text token_hash UK
    instant created_at
    instant revoked_at
  }
  OPEN_LINK {
    text id PK
    text meeting_key FK
    text key UK "in plain"
    instant created_at
    instant revoked_at
  }
  PENDING_VOTE {
    text id PK
    text open_link_id FK
    text email
    text name
    text choices "JSON, slot id to value"
    text token_hash UK
    instant created_at
    instant replaced_at
    instant confirmed_at
  }
  INVITABLE_GROUP {
    text id PK
    text email UK
    text name
    instant added_at
  }
  NOTICE {
    text id PK
    text meeting_key FK
    text invitee_id FK "null for vote-confirmation alone"
    text organiser_email
    text kind "invitation, reminder, link-again, cancellation, dates-changed, vote-confirmation, pick-date, cancellation-warning, date-confirmed, meeting-changed, date-dropped"
    text status "pending, sent, failed"
    instant created_at
    text mail_key UK "the e-mail's idempotency key"
    plain_datetime told_starts_at "the date an e-mail to a guest told, else null"
    plain_datetime told_ends_at
    text told_place "null where it told no place"
  }
  CALENDAR_EVENT {
    text id PK
    text meeting_key FK
    text slot_id FK
    text calendar "always association"
    text calendar_id "the calendar it was sent to"
    text calendar_name "as Google last called it"
    text event_id "chosen by the app"
    text request_id "Meet's"
    text status "pending, created"
    text etag
    text starts_at "Prague wall clock"
    text ends_at "Prague wall clock"
    bool has_meet
    bool is_moved
    text html_link
    text meet_link
    instant attempted_at
    instant created_at
    instant deleted_at
    instant delete_sent_at "the organiser's cancellation"
    instant delete_failed_at
  }
  EVENT_DETAIL_CHANGE {
    text id PK "random, carried by the event"
    text calendar_event_id FK
    text title "null when not changed"
    text description "null when not changed"
    text place "null when not changed"
    instant sent_at
  }
  SETTINGS_CHANGE {
    text id PK
    instant at
    text person_id FK "who made it"
    text field "administrator, organiser-group, invitable-group, calendar, app-account"
    text old_value "null: there was none"
    text new_value "null: there is none any more"
  }
  APP_ACCOUNT {
    int id PK "always 1, so there is one at most"
    text email
    text refresh_token "encrypted"
    instant connected_at
    text connected_by "the administrator's address"
    instant disconnected_at "Google stopped accepting the token"
  }
  ASSOCIATION_CALENDAR {
    int id PK "always 1, so there is one at most"
    text calendar_id "Google's id of the calendar"
    text name "as Google last called it"
    bool has_meet "as Google last said"
    instant chosen_at
  }
```

Every row's id is a CUID the app makes (`newRowId()`), which no row is given again, and the order
the rows were written in is their `rowid`, never their id; the two tables of one row keep `id = 1`
(the server kit's [docs/migrations.md](../../../packages/server-kit/docs/migrations.md)). The
migrations are the schema's one source: `app/data/schema.generated.ts` describes the tables and their
rows to the code and is written from them, and a test fails while it differs.

**Who signed in and whom a meeting invites are two tables.** `people` holds the domain accounts that
signed in, as in every Remix app of the repository, kept while a session, a change of Settings or the
list of administrators names them (§ Background jobs, Session sweep). `invited_people` holds everybody a
meeting invites, its organiser included, by address, with the name the meeting shows; a guest is only
there. Somebody on the domain is usually in both, and each sign-in writes the name Google gave into
both, so a meeting keeps its organiser's name once their row of `people` is gone (log 0249).
`administrators` goes by address too, since an administrator is named before they first sign in; when
the role was given orders Správci. The people, the administrators and the sweep are the server kit's
(`sign-in/`). A change of Settings is a row of `settings_changes` (the server kit's
`settings-changes/`), one for each value, kept for good; `app/domain/settings-fields.ts` names the
fields. A calendar's value is its ID and its name in JSON, since two calendars may have one name; the
picked one has the name it was picked under, the former one the name Google gave it last. A calendar
renamed in Google is no change of Settings, and the page reads its later name from the next change,
the latest one's from the calendar Settings have now.
The organiser groups and the groups offered for invitation have a table each, a
list with names as Publikace's groups are; Settings writes both, and a meeting invites
no group that is not on the second. The app account has a table of one row (§ Connecting the app's account);
so has the picked calendar (§ The association's calendar). A guest link stores no expiry: it is derived from the meeting
when the link is opened (`security.md` § Guests and their links). An open link keeps its key in
plain, so the organiser can copy it again, and a meeting has at most one unrevoked
(`security.md` § The open link); `arrived_via` tells who came through one, and only such an
invitee is deleted (`17h`): the row takes its votes, guest links and notices with it, and the
address's pending votes for the meeting, confirmed or not, are deleted in the same transaction. A pending vote is what a
visitor sent through the open link, waiting for the address to be confirmed: nobody sees it, a new
form for the same meeting and address, _Poslat znovu_ or a send from _Zadat jinou adresu_ marks the
previous one replaced, and only
its confirmation link turns it into a vote. A notice is one e-mail the app asked for, written with
the meeting before it leaves and marked sent or failed after; it is what the daily limit counts,
the record of an invitation that failed, and what tells the reminders whether an e-mail is still due.
An e-mail that job sends again opens its row anew, so `created_at` is then its last attempt. A `vote-confirmation` notice goes to an address that is
no invitee yet, so it has none; it counts the open link's 100 a day and never the organiser's 300. A vote is one row per invitee
and date, replaced whole by the next one; `voted_at` is when the invitee last sent it, kept when
a removed date takes votes with it, so votes hidden at the first vote stay hidden. A date added by
an edit gets a random id, never one a removed date had: an open page, a pending vote or a
confirmation names a date by its id and would otherwise reach another one (log 0135). A pending
vote's id is random too: the visitor's session names it. Free/busy is
never stored (§ Free/busy). The overview and the archive read a person's meetings by their invitee address,
indexed for it, and the tag follows the meeting's state as it is read.

**A meeting's state moves through one table.** `MEETING_MOVES` in `domain/meeting-state.ts` lists,
for every state, the states it may move to, as the diagram in `product.md` § Meeting states draws
them; `canMove` and `movesInto` read it. `move()` in `data/meeting-moves.server.ts` is the only
write of `state`: an update of the meeting only while its state as read is one of
`movesInto(state)`, and no changed row means another request moved the meeting first. _PickDate_
is read, never written by time: a stored `voting` whose `deadline` is before today's Prague date
reads `pick`. `stateOn` in the domain says so of a row already read, through `stateIn()`, and every
store asks it before it writes a vote, a join, a pending vote's confirmation or a reminder;
`isReadAs(states, today)` says it in the `where` of a query and `effectiveState(today)` in SQL, and a
test holds the three to one answer. Extending the deadline is a move from `pick` to `voting` that
writes the new `deadline` in the same update. The
module stands apart from `meetings.server.ts` so the open link's store can read the state without
an import cycle.

**A meeting's event is a row of `calendar_events`**, at most one live per meeting. It is written
`pending` before Google is called, with the event id the app chose, and becomes `created` in the
same transaction that moves the meeting to _Confirmed_; that move also writes `deadline =
MIN(deadline, <the day of the confirmation>)`, so voting ends the day a date is confirmed. The row
holds the date the calendar holds, which is what the overview, the archive's order and the guests'
links read; for a cancelled meeting the last two read `cancelled_at` instead. An event deleted in
the calendar leaves its row as a tombstone (`deleted_at`) beside the next attempt, so the organiser
is told even when somebody else's visit noticed it; the next confirmation or an extension removes
it. A cancellation keeps it for good, and leaves one behind a confirmed meeting too: the meeting's
page, its e-mail and the archive read the date the meeting had from it. `delete_sent_at` and
`delete_failed_at` carry the last attempt to delete the event (§ Cancelling a confirmed meeting). A
change of the meeting's texts is a row of `event_detail_changes` under a random id, written before
the event is changed and deleted once it is known how the change ended; one nobody knows the end of
goes with the event's row (§ Changing a confirmed meeting's details).

A reminder is a `reminder` notice per invitee without a vote, the organiser never, written in one
transaction with a new `guest_links` row for each guest (the invitation's stays unrevoked), and
sent under its notice's key, from _Připomenout_ and the job alike. The time of the last reminder of a meeting that was not
failed whole is the start of its 24 hours; the notices count in the organiser's 300 a day, and the
store refuses the whole reminder when they would not fit.

**An edit and an invitation of more people are one transaction each**, which reads the meeting
again and checks everything against what it read: the state, a pending confirmation, what the first
vote locks, the 60 and the day's e-mails. The edit form says how it was last drawn (with or without
votes, with which values and dates), so a change the organiser made is told from one that happened
meanwhile: `followMeeting()` and `keptRows()` in `domain/drawn-edit.ts` take every value left as it
was drawn, and every drawn date removed since, from the meeting as the transaction reads it.
`planEdit()` in `domain/meeting-edit.ts` checks and saves what is left, `redrawnForm()` draws a
refused form from it, and `hasUnsavedChange()` in `domain/unsaved-edit.ts` tells whether an edit
that came too late had changed anything. A drawn date is known by its start, never by its id, which
a change of the length replaces, and so is a date marked _Odebrat_. When the browser brings the page
of a sent form back from its back/forward cache, the page loads again if the meeting has changed
(`FreshOnReturn`): the values it was drawn with are from before the save. Removed dates, their
votes, new dates, a guest's new link and the pending notices are written together, and the e-mails
leave after the commit. The addresses an e-mail about changed dates may not have
reached are shown to the organiser once: the session keeps the notices' ids, never an address. Those of
an e-mail about a confirmed meeting or a cancellation stay on its page and are read from the notices
(`data/unreached-guests.server.ts`), since that e-mail may leave at night.

## Flows

### Creating a meeting

```mermaid
sequenceDiagram
  actor O as Organiser
  participant A as Schůzky
  participant GM as Group membership script
  participant P as People / Groups API
  participant C as Calendar API
  participant M as Mail service of schuzky@
  O->>A: GET /new
  A->>GM: is O in an organiser group? (cached 10 min, asked ahead from 5)
  GM-->>A: yes
  O->>A: type "red"
  A->>P: search people and allowed groups (as schuzky.app@)
  P-->>A: Redakční rada (7), …
  O->>A: add dates or people (POST /new/availability)
  A->>C: freeBusy, the months not cached, ≤50 calendars per call
  C-->>A: busy intervals / notFound
  A-->>O: counts per date, who is busy
  O->>A: POST /new
  A->>P: expand groups to members (now, once)
  A->>A: store meeting, slots, invitees, guest links (hashed), pending notices
  A->>M: one invitation per invitee, rendered by the app (signed)
  A->>A: mark each notice sent or failed
  A-->>O: /m/{key}, toast "Pozvánky odešly"
```

The directory and the mail line are interfaces of the app's own (`app/directory/`, `app/mail/`),
with a fake in the suite and on `/_fake`; how the real directory is read is in § The directory. Only a
group on the allow-list is offered or expanded, and a group the directory cannot expand at save stops
the save with nothing stored. **An address on the domain has to be somebody**: one the directory names,
or one whose owner has a row of `people`, so signed in within about a week or is
named by the list of administrators or by a change of Settings (§ Background jobs, _Session sweep_).
A change of Settings is kept for good, so a former administrator's address is taken here even after
Google deleted the account: accepted, since it is a handful of people an organiser would have to ask
for by address. Any other is asked for as a group. One on the allow-list is expanded as a group; one that cannot be read refuses the save at the field, since the invitation
would reach nobody who can vote: Google answers alike for a typing error, for somebody's second
address and for a group that hides its members. While the directory does not answer, the address is
saved as typed, unless it is on the allow-list. In _Pozvat další_ somebody already invited is not
asked about: they are skipped anyway. Dates are kept in time order. The meeting, its people and a
pending notice for each invitation are written in one transaction, which counts the day's meetings
and e-mails first; the invitations go after it commits, eight at a time (§ E-mail), and a failed one
never undoes the meeting: its notice is marked failed and the toast says how many sends were not
confirmed. A form sent twice carries the same submission key and lands on the meeting the first
saved.

### A guest votes

```mermaid
sequenceDiagram
  actor G as Guest
  participant A as Schůzky
  G->>A: GET /m/{key}/i/{token}
  alt hash(token) matches, not ended, not revoked
    A-->>G: Set-Cookie (path /m/{key}, HttpOnly, Secure, Lax), 303 → /m/{key}
  else ended or revoked
    A-->>G: 410, the card of a link that no longer holds
  else matches nothing
    A-->>G: 303 → /m/{key}, the choice card (10c)
  end
  G->>A: GET /m/{key} (the cookie's token checked again)
  A-->>G: dates, votes of others (no calendar estimate), the name field
  G->>A: POST vote with the name (first vote)
  A->>A: votes replaced, the guest's name kept
  A-->>G: 303 → /m/{key}, toast
```

### A guest asks for the link again

```mermaid
sequenceDiagram
  actor G as Guest
  participant A as Schůzky
  participant M as Mail interface
  G->>A: POST /m/{key}/link (e-mail)
  A->>A: 1 per 5 min per address and meeting, 20 per hour per IP (limit_events)
  alt an invited guest, under 3 a day for them and under 300 for the organiser
    A->>A: revoke the old link, store a new one, a link-again notice
  end
  A-->>G: 303 → /m/{key}, the same card for any address
  opt a new link was stored
    A->>M: the new link, after the answer
  end
```

### Someone votes through the open link

```mermaid
sequenceDiagram
  actor U as Domain user
  participant A as Schůzky
  participant G as Google
  U->>A: GET /m/{key}/o/{token}
  alt an invitee, or a meeting cookie that still holds
    A-->>U: 303 → /m/{key}
  else the key matches nothing
    A-->>U: 303 → /m/{key}, the choice card (10c)
  else off, replaced, past voting, past or cancelled
    A-->>U: 410, its card (17g)
  else signed out: the visitor's form (17c)
    U->>A: POST /m/{key}/o/{token} (name, e-mail, vote, honeypot, CSRF)
    A->>A: honeypot, fields, 20 an hour per client IP
    A->>A: one transaction: the link holds, 1 per address per 5 min, 100 a day per meeting, replace the address's row, insert the pending vote and a notice
    A->>A: the confirmation e-mail (17f), not awaited
    A-->>U: 303 → the link, the card (17e)
    U->>A: GET /m/{key}/i/{token} from the e-mail
    A->>A: confirm: one transaction, record the vote, add the invitee (arrived_via open-link)
    alt a guest
      A-->>U: 303 → /m/{key}, the meeting cookie, toast
    else a domain address
      A-->>U: 303 → /sign-in/google?silent=1&redirectTo=/m/{key}
      U->>G: Google sign-in, silent first
      G-->>U: back to the meeting, toast (or /sign-in?redirectTo=/m/{key}: with error=expired when the sign-in ran out, with no message when nobody was let in)
    else off, replaced, voting over (or 409, full)
      A-->>U: 410, its card (17g) with the vote that did not count
    else every date it answers was removed meanwhile
      A-->>U: 303 → /m/{key}, invited, no vote written (an earlier one stays), toast
    else a newer send replaced this row
      A-->>U: 410, Odkaz už neplatí (10c)
    end
  else signed in, not invited
    A->>A: one transaction: the link still holds, under 60 invitees, insert (arrived_via open-link)
    A-->>U: 303 → /m/{key}, toast (or 409, the full card)
  end
  Note over A,U: a meeting cookie whose link no longer holds is forgotten on every answer
```

### Confirming a date

```mermaid
sequenceDiagram
  actor O as Organiser
  participant A as Schůzky
  participant C as Calendar API
  O->>A: Vybrat (14a) → dialog (14c)
  A->>C: events.insert as schuzky.app@, sendUpdates=all, conferenceData
  C-->>A: event id, etag, Meet pending → success
  A->>A: meeting → confirmed (only now)
  A-->>O: 14e, toast
  Note over C: Google tells every guest
  Note over A: and the app those outside the domain
```

**The event goes into the picked calendar** (§ The association's calendar), which the dialog names.
Without one, or without the app's account, nothing is sent and the dialog says whom to turn to
(`14af` before anything is asked). The attempt stores the calendar's id and name before the call,
and the event keeps them: every later read, change and delete goes to that calendar, and its dialogs
name it, whatever is picked since.

If `events.insert` fails, nothing changes in the database and nothing is sent: the dialog shows
the error (`14k`). The event is created first and the state changed second, with an event `id` the
app chooses saved as a pending row before the call: a retry first reads that id, finishes the
confirmation when the event exists and inserts only when Google says it does not, and Meet's own
`requestId` keeps the conference from being made twice. An id Google has never held (the
event's 404) is sent again exactly as it was, its date and Meet included, so an earlier insert
still on its way lands as the same event and the meeting is confirmed on that attempt's date; once
that date has begun, a new attempt takes the date asked for now. An event deleted in the
calendar (410 or `cancelled`) frees the attempt for a new id at once. Google's refusal of it, or its date
having begun, frees it only five minutes after the last sending whose answer was lost: until then that
sending may still land, and the dialog says what it says of a lost answer. A 404 for the calendar itself is
_unavailable_, never a deleted event; Google answers both alike, so the adapter asks for the calendar
after every 404 of a read. While that read fails, the retry answers as the lost answer
did, since the earlier attempt is still unknown. An attempt younger than the adapter's timeout
(60 s), a resent one included, is still in flight, and a second confirmation from another tab
calls nothing. The next visit to the meeting finishes an attempt whose event turned out to exist; only
the button inserts. The dialog's errors are drawn with a 4xx status, as a refused form's are. Voting ends with the confirmation: the deadline becomes the day of it when it
was later.

What Google's answer to a write means is decided in one place, `createGoogleCalendar()`
(`app/calendar/google-calendar.server.ts`, log 0151):

| Google                                                              | What it means                                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 2xx                                                                 | done; with a body the app cannot read, lost                                          |
| 409 to an insert                                                    | lost: the id is taken, so the event is looked for                                    |
| 412, 410                                                            | the event has changed since, the event is deleted                                    |
| 404, 403 without the right, the app's own fault, no account         | unavailable: nothing was written and somebody has to mend the account or the sharing |
| 400, 401, 429, 403 for too many calls, no token in time             | refused: nothing was written and trying again may help                               |
| 400 to an insert with Meet, into a calendar whose list says no Meet | no Meet: nothing was written, and the date can be confirmed without the link         |
| 5xx, a broken connection, 20 seconds without an answer              | lost: the next read tells                                                            |

**A calendar without Google Meet** (`14ae`) is known ahead from `has_meet`: the dialog locks the
checkbox and the button reads _Potvrdit bez Meetu_. When Google refuses Meet although the app thought it
allowed, the refusal says so and `has_meet` is corrected. An earlier attempt with a link, sent again and
refused so, gives way to a confirmation without one once it can no longer land; when another calendar has
been picked since, the dialog names that one first and the organiser confirms again.

Before an edit or an invitation is saved, or the meeting is cancelled, `settle()` asks the calendar
about a pending attempt (log 0135). An event that exists confirms the meeting and nothing is saved,
while a cancellation goes on as that of a confirmed meeting; one deleted in the calendar, or still
missing five minutes after the attempt, lets the write through, which drops the attempt in its own
transaction; a younger one, or a calendar that does not answer, refuses the save with the form as
typed, or the cancellation in its dialog. The transaction checks once more that no other attempt
began in between.

### Cancelling a confirmed meeting

```mermaid
sequenceDiagram
  actor O as Organiser
  participant A as Schůzky
  participant C as Calendar API
  O->>A: Zrušit schůzku (14q)
  A->>C: events.get, as any visit does
  A->>A: delete_sent_at (the intent, before the call)
  A->>C: events.delete, sendUpdates=all
  alt deleted
    A->>A: meeting → cancelled, the event's row a tombstone
    A-->>O: 14v, toast
    Note over C: Google tells every guest
    Note over A: and the app those outside the domain
  else failed
    A->>A: the attempt before it put back
    A-->>O: 14r in the dialog
  else answer lost
    A-->>O: 14r in the dialog, then 14s on the page
  end
```

The event goes first and the state second, the mirror of a confirmation
(`app/calendar/cancel-meeting.server.ts`, log 0137). The intent is written before the call, so whoever
reads the event later knows whose deletion they see. `cancelled_at` is the time the delete was sent.

| The calendar says                       | No delete of the app's unanswered                                            | The app's delete unanswered                                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| read: deleted                           | _Vyberte termín_ (§ Keeping the event honest)                                | cancelled, also past the stored end; Google has told everybody, and the app tells the guests outside the domain |
| read: there                             | nothing                                                                      | failed once 5 minutes (`ATTEMPT_SETTLES_AFTER`) have passed                                                     |
| read: missing, or no answer             | nothing                                                                      | still unknown                                                                                                   |
| delete: done                            | cancelled; Google tells everybody, and the app the guests outside the domain | the same                                                                                                        |
| delete: gone already (410)              | cancelled; the app writes to everybody invited, since Google may have not    | cancelled; the earlier delete did it, and the two tell as after one that is done                                |
| delete: refused, unavailable, not found | nothing changes, and the dialog says so                                      | still unknown: the earlier one may have deleted the event                                                       |
| delete: no answer                       | unknown until the next read                                                  | unknown until the next read                                                                                     |

A 404 is never taken for a deleted event: the app may have lost the calendar. The cancellations of
one meeting go one after another in the process, so a second tab's knows how the first one ended. A
delete still on its way from a process that died is the one that can overlap with another: each
sending has a `delete_sent_at` of its own, so a refusal puts back only what it replaced, and a 410
after it counts as that delete's work.

A visit may finish the cancellation while the request still waits for Google. Whatever the request
then learns, it answers that the meeting is cancelled; a 410, or a failure with no earlier delete
unanswered, means that somebody deleted the event by hand, so it still writes the app's e-mails to everybody, but for
a guest who got one from that visit. When its answer is lost, nothing tells the two deletions apart: the
app takes the deletion for its own, and nobody on the domain is told if it was not.

**Anything else that changes a confirmed meeting or its event asks `isCancellationPending()` first**
(`domain/cancellation.ts`; `NO_DELETE_PENDING` in a query), since the event may go any moment.

### Changing a confirmed date

```mermaid
sequenceDiagram
  actor O as Organiser
  participant A as Schůzky
  participant C as Calendar API
  O->>A: Změnit termín: the new date, the date seen
  A->>C: events.get, as any visit does
  A->>C: events.patch, sendUpdates=all, If-Match: etag
  alt changed
    A->>A: the event's row takes the new date
    A-->>O: the meeting, toast
    Note over C: Google tells every guest
    Note over A: and the app those outside the domain
  else changed or deleted since the read (412, 410)
    A->>C: events.get, and the whole is decided again
  else failed
    A-->>O: the dialog says so
  else answer lost
    A->>C: events.get, once
    A-->>O: the meeting when the event moved, else the dialog: not known yet
  end
```

The event goes first and the date second (`app/calendar/change-date.server.ts`, log 0138). The
meeting's state does not move. The change carries the `etag` of the event the app has just read, so
Google refuses it once the event has changed since: a late change or a second one never overwrites a
newer one, and no intent is written down first.

| The calendar says      | What the app does                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| changed                | takes the event's times and `etag`, forgets a cancellation that had failed                                                                                            |
| changed since (412)    | reads the event and decides again, three times at most                                                                                                                |
| deleted (410)          | reads the event; the meeting goes back to _Vyberte termín_                                                                                                            |
| refused                | changes nothing; the same change can be sent again. While the event cannot be read, the dialog does not say which date holds, since an earlier change may have landed |
| unavailable, not found | changes nothing; a 404 may mean that the app has lost the calendar                                                                                                    |
| no answer              | reads the event once; on the new date it is changed, on the old one still unknown, since the change may be on its way                                                 |

Nothing is sent when the event stands at another time than the form says the organiser saw, which is
also how a second tab drawn before the first one's change ends. An event that already stands on the
date asked for counts as changed. The changes of the date and the cancellations of one meeting wait
for each other in the process (`app/calendar/meeting-queue.server.ts`). A change without an answer
does not hold a cancellation back: once the event is deleted, the change gets 410 or 412.

### Changing a confirmed meeting's details

```mermaid
sequenceDiagram
  actor O as Organiser
  participant A as Schůzky
  participant C as Calendar API
  O->>A: Upravit schůzku: the texts typed, the texts drawn
  A->>C: events.get, as any visit does
  A->>A: event_detail_changes: a random id, the changed texts
  A->>C: events.patch with the id, sendUpdates=all, If-Match: etag
  alt changed
    A->>A: the event's new etag, the meeting's texts
    A-->>O: the meeting, toast
    Note over C: Google tells every guest
    Note over A: and the app those outside the domain
  else changed or deleted since the read (412, 410)
    A->>C: events.get, and the whole is decided again
  else failed
    A-->>O: the form as typed says so
  else answer lost
    A->>C: events.get, once
    A-->>O: the meeting when the event carries the id, the form (not known yet) when it has not changed
    Note over A: changed without it: the whole is decided again
  end
```

The event goes first and the title, description and place second
(`app/calendar/change-details.server.ts`, log 0139). The guard by `etag`, the three rounds after a 412
or a 410 and the queue are those of a changed date; what differs is how the app knows its own change.
A date shows on the event; a text does not say who wrote it, and the calendar is free to return it in
another shape. So every change gets a random id, stored with the texts before the call and sent as a
private property of the event. Whoever reads the event with that id, this request or a visit a week
later, knows that the change landed.

- **One place writes the texts.** `takeFound()` in `data/calendar-events.server.ts` applies them in the
  transaction that stores the event's new `etag`, and only when that update changed a row. An `etag`
  is never stored without the texts that came with it, so a later 304 hides nothing, and a slow read
  does not put an older text over a newer one.
- **Only what the organiser changed is sent.** The form carries the texts it was drawn with. A field
  goes out when it was changed and differs from what the meeting says now. A form that comes back
  unsaved leaves out the drawn text of the fields that were changed. While a change without an answer
  may still land, such a field is sent even where the meeting says the same: the old text put back
  gives the event a new `etag`, and the late change gets 412.
- **A row of `event_detail_changes` is a change that may still land.** It was sent under the event's
  stored `etag`, so once another is stored the change has landed or never can: `takeFound()` writes the
  texts of the one that landed and deletes every row of the event. One the calendar refused goes at
  once. After a lost answer the change is unknown while its row is there; without it the change is
  saved when the meeting has its texts, and is otherwise sent again.
- **The description in the event ends with the link back to the meeting**, which the meeting's own does
  not have.

| The calendar says      | What the app does                                                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| changed                | takes the `etag` and the texts, forgets a cancellation that had failed                                                                                                                       |
| changed since (412)    | reads the event and decides again, three times at most; an answer to the invitation is such a change                                                                                         |
| deleted (410)          | reads the event; the meeting goes back to _Vyberte termín_, and what was typed is shown as text                                                                                              |
| refused                | changes nothing; the same texts can be sent again                                                                                                                                            |
| unavailable, not found | changes nothing; a 404 may mean that the app has lost the calendar                                                                                                                           |
| no answer              | reads the event once; with the change's id on it the meeting is saved, also when the event has ended meanwhile; an event changed without it is decided again, as after a 412; else not known |

### Free/busy

`createFreeBusy()` in `app/calendar/free-busy.server.ts` is the one place that asks the calendar who
is free, and what it learns stays in its memory. `estimatesFor()` decides whether a page asks at
all: **only for a viewer signed in on the domain**, and only while the meeting votes or waits for
its date. It asks about the members without a vote, and about the viewer while their form is drawn;
with the votes hidden, an invitee's page asks about the viewer alone. A guest's page and a visitor's
never reach it, so there is nothing to leave out of them.

- **The unit is one person and one whole month**, Prague time, from today on. Another date or length
  in the same month asks Google nothing. A question reaches 12 months at most.
- **One call carries at most 50 people**, Google's limit, and two pages at once share it. Only the
  addresses asked about are taken from the answer.
- **An answer is kept 10 minutes.** One in which any calendar did not answer is asked again after a
  minute.
- **A page waits 2 seconds**, then draws _nevíme_; the call itself runs on for at most 15 and a late
  answer serves the next page. The reader knows a calendar that is not shared from one that did not
  answer, and the page says so under the overview.
- A restart forgets everything, and the next page asks again.

The two forms that propose dates ask by themselves while they stand open, 400 ms after the last
change: `POST /new/availability` sends the dates nothing is known of yet, the length and the
invitees' addresses, since the meeting is not stored yet, and `POST /m/{key}/availability` sends the
dates and the length, since the people are the meeting's. The answer names each date by the day and
time as they were sent, because the form's rows hold nothing else that stays the same. When a
calendar or the app did not answer, the form asks once more after 5 seconds, when a calendar that
was only slow has answered the reader. Neither answer stores anything. Without a sign-in both get a
plain 401, not the sign-in page: nobody would see its word that the sign-in ran out, and the form's
save would then have nothing left to say (`refusedForm` in `app/router.ts`).

### The directory

`createGoogleDirectory()` (`app/directory/google-directory.server.ts`) answers three questions as
`schuzky.app@`: who matches a search, who an address is, and who is in a group. What Google lets
the account read is in `google-workspace.md` § Directory.

- **People are listed, not searched.** The domain's people are read whole, by pages, and searched in
  the app, word by word and without diacritics. Only a person's main address counts, since nobody
  signs in with another, and the apps' own accounts are left out (`app/domain/app-accounts.ts`).
- **The list is kept in memory for 10 minutes**, never in the database, and callers at once share one
  reading. After a failure nobody asks for a minute. A list of nobody counts as no answer:
  the account itself is in it, so an empty one means that Contact sharing is off.
- **A group is always read in full and anew** when it is added in Settings, shown by a name in the
  form or expanded at save: its members by pages, nested groups one by one, everybody once. One
  reading has 10 seconds altogether, and one save 15 for all of its groups, so it ends within the
  proxy's minute; a form drawn again waits for its groups' members for 5. A member outside the
  domain, which Google gives as `OTHER`, is a person by its address; an `OTHER` on the domain is not.
  A member that is neither a person nor a group with an address, such as the whole domain, makes the
  group one that cannot be invited, since no group is invited in part.
- **A group that cannot be read is refused, a directory that does not answer is waited for.** A 404
  and a 403 are the first (`unknown-group`, with the nested group it ended at). A 403 that names the
  app's own trouble, a disabled API or a missing permission, is the second (`unavailable`), and is
  reported. Any other reason Google gives with a 403 is logged. A log line says what was asked for by
  kind, never an address or a query.
- **The search offers the groups of the allow-list** by name and address, with their size, from an
  answer kept 10 minutes (`suggested-groups.server.ts`), which also keeps their listed names current;
  one that cannot be read is left out, and so is one still being read after 2 seconds, until the next
  search.

In Settings › _Skupiny k pozvání_ a group is added only after its members were read, so the form is
drawn only while the account is connected. Removing a group leaves earlier meetings alone: its
members became invitees when those were saved.

### Connecting the app's account

Every call to Google's APIs is made as `schuzky.app@`, which an administrator connects once in
Settings › _Účty Schůzek_ (`16c`). The mechanism is the server kit's (`app-account/`), shared with
Žádosti and in part with Publikace, and so are the words around connecting
(`connection-words.ts`); the scopes, the permission's name and what the card and the banner say are in
`app/domain/app-account.ts`.

- **`POST /settings/account/connect` → Google's consent → `GET /settings/account/callback` →
  `/settings#accounts`**, for administrators only, both ways. How it went travels in the session,
  never in the address. A sign-in that ran out meanwhile comes back to Settings, since Google's
  code works once.
- **One account and every scope, or nothing.** Only `APP_ACCOUNT_EMAIL` with all the scopes is
  stored (`google-workspace.md` § The app account's scopes); any other return writes nothing and
  leaves a connected account as it was. A missing permission and a cancelled consent get the same
  sentence; which scope was missing is in the log.
- **The state is the row**: none is _Nepřipojeno_, `disconnected_at` is _Odpojeno_. Google answering
  `invalid_grant` to the stored token sets it, and so does a token that no longer decrypts. Any
  other failure of Google changes nothing.
- **The banner** over every screen of an administrator reads the state on each request
  (the kit's `account-status.server.ts`), so it goes with the state.

The directory, the list of calendars and the calendar itself take their access token from
the kit's `createConnectedAccount()`. All call Google through `createGoogleCall()`
(the kit's `google/google-call.server.ts`), which waits for the token and the answer no longer than its
caller and says whether anything was sent. The first two read through `createGoogleRead()`
(`app/google/google-read.server.ts`) above it, which tells Google's answers apart: what is hidden, what
may pass, and what is the app's own fault, which alone is reported. The calendar also writes, so it
reads the answers itself (§ Confirming a date).

### The association's calendar

An administrator picks the calendar confirmed meetings are written into in Settings › _Kalendář
spolku_ (`16h`–`16j`). Its id, its name and whether it has Meet are the one row of `association_calendar`; no row means none has
been picked, and a pick is only ever changed. A confirmation reads it with `AssociationCalendarStore.find()`
(§ Confirming a date). The fake app and the suite may confirm before a pick, into
`host.unpickedCalendar`, which production refuses.

- **Three questions, one answer of Google.** The dialog at `/settings/calendar`, its save and the check
  of the picked calendar all read the account's whole list of calendars
  (`app/calendar/google-calendars.server.ts`, 10 seconds at most) and tell from it what the app may
  write into, what has Google Meet and what it no longer sees.
- **Only calendars the app may write into are offered**, never a member's own
  (`security.md` § Calendar data). The own calendar of `schuzky@` is the one to pick, since Google's
  e-mails about an event come from the address of its calendar's owner (log 0253). The save reads the list again, so one whose sharing changed
  meanwhile is refused. The app remembers the last list in memory, only to draw the dialog again when
  Google does not answer the save and to name a calendar that is gone from the list.
- **A calendar without Google Meet can be picked**, and the dialog says what will not work: a meeting
  with a Meet link cannot be confirmed into it.
- **Settings never waits for Google.** The page shows the stored name and asks
  (`POST /settings/calendar/check`) once it stands, once a load. The answer updates the name, also with the events in
  that calendar, and whether it has Meet, and shows at most one thing to mend: the calendar is not visible, the app may only read it, or it has no Meet. No
  answer shows nothing.
- **Nor does it wait for the membership service.** It asks which organiser groups the service does not
  know the same way (`POST /settings/groups/check`), and the answer shows the note drawn hidden under
  each of them. A service that does not answer shows none.
- **Changing the calendar moves nothing.** Meetings confirmed before stay in the old one, where the app
  changes and cancels them as long as it may write there, by the calendar stored with each event.
- **A calendar lost for good leaves its meetings as they were.** The app cannot tell a deleted calendar
  from one it no longer sees, so it decides nothing: a meeting confirmed there can be neither moved nor
  cancelled, an attempt there holds its meeting back, and the nightly jobs report the failure until
  the calendar is shared again (log 0151).

### Keeping the event honest

After confirmation Google Calendar is the source of the date. When an invitee or the organiser
opens a confirmed meeting, and once a night for all of them, the app reads its event
(`events.get` with the stored `etag`), also after the stored end, since a move made before it
may have gone unnoticed. A guest whose personal link the stored end has already closed gets the
_ended_ card without a read; the nightly check catches that move for them:

- moved in the calendar → the app takes the new start and end, not the title, description or
  place: those are Schůzky's, and a description may come back as HTML, with the app's own link in
  it. Only a change of the app's own, known by its id, brings its texts (§ Changing a confirmed
  meeting's details). Guests' personal links then end with the new time. An event that stands exactly on a
  proposed date, start and length, has that date for the chosen one (`slot_id`), whoever moved it;
  at any other time the page says _změněno v kalendáři_ (`is_moved`, `14e`);
- deleted in the calendar, unless by the organiser's cancellation (§ Cancelling a confirmed meeting) →
  the meeting goes back to _Vyberte termín_, the event row stays as a
  tombstone, and the organiser's page says so until a date is confirmed again or voting is
  extended; once the stored end has passed, the meeting keeps the date it took place on.

Either way the guests outside the domain get the app's e-mail (§ E-mail).

## Background jobs

| Job                | When           | Does                                                                                                                                                                                                                                                                                                                         |
| ------------------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reminders          | every day 8:00 | deadline tomorrow → remind non-voters; deadline passed and a date still to come → remind the organiser (every 2 days); cancelled the next night → warn the organiser                                                                                                                                                         |
| Event check        | every day 2:00 | the read above for every confirmed meeting, also after its stored end, and what became of a confirmation without an answer; then the e-mails to guests about a confirmed meeting that still wait                                                                                                                             |
| Past and abandoned | every day 2:30 | confirmed and ended → _Proběhlo_, after its event is read again; not confirmed 14 days after the last date → _Zrušeno_, once the organiser was warned on an earlier day; then the same e-mails                                                                                                                               |
| Session sweep      | every day 3:00 | deletes expired sessions, as Žádosti's job does, and the people no session, no change of Settings and no administrator names                                                                                                                                                                                                 |
| Retention          | every day 3:10 | deletes meetings and all that is theirs 12 months after the end, a past one after its event lost its guests from outside the domain and its description, people no meeting invites, pending votes that can no longer be confirmed, not even after an extension, and confirmed ones whose address the meeting does not invite |
| Limit sweep        | every hour     | deletes the counted link requests older than an hour                                                                                                                                                                                                                                                                         |

A job is one entry of `JOBS`
(`app/jobs/jobs.ts`: its key, its Prague time, its words) and one function in
`app/jobs/job-work.server.ts`.

**When a job runs.** The app looks at the clock every minute (the server kit's
`jobs/job-runner.server.ts`) and
starts each job whose last time is later than its last scheduled run.

- **A time missed while the app was down is made up for at the next start**, once, however many were
  missed. A job that never ran waits for its first time.
- **A job never runs twice at once**, and the jobs do not wait for one another. A run the process
  died in is not repeated and the job runs at its next time, unless its entry says after how long it is
  taken up again (`resumesAfter`). Only the reminders have it, 15 minutes: they send nothing twice, and
  a voter has no later day.
- **_Spustit teď_** starts a job once, beside its schedule, and records who asked.
- **On shutdown** the app starts nothing more and waits for the jobs that run before it closes the
  database.

**Every run is recorded** (`job_runs`) with its start, end and outcome and shown on _Úlohy na pozadí_
(`16d`), with the same tags as Publikace; a job's page shows its runs of the last 30 days, and older
ones are deleted after each run, but for the job's last one without an error. A job that throws is _S chybou_, a line in the log and an event in
the host's Sentry. A job may also go through and say that it failed, with a summary its words on the
page are made of (`job_runs.summary`). Settings sums the jobs up in one sentence (`16a`). Two failures in a row, or a job
that stopped running, put a banner over the administrators' screens, as in Publikace.

**The reminders** (`app/jobs/reminders.server.ts`, `app/data/timed-notices.server.ts`) write each
meeting's e-mails in one transaction that reads the meeting again, and send them after it.

- **Which day it is decides, not the hour.** A run made up for later in the day still sends. When the
  app was down the whole day before the deadline, the voters are not reminded: _voting ends tomorrow_
  would no longer be true.
- **A voter is reminded once in 24 hours**, by hand or by the job. A voter who lacks a choice at a
  date added later is not: they got the e-mail about the change.
- **The organiser is asked to choose on the first morning after the deadline and every 2 days**, until
  the last proposed date has begun. An extended vote starts it over.
- **The organiser is warned in the morning of the 14th day after the last proposed date**, once
  (`domain/abandonment.ts`). The job that cancels the meeting asks for that warning, `sent` on an
  earlier day, so a warning that comes late or fails moves the cancellation with it.
- **An e-mail nobody confirmed is sent again by the next run**, on the same row and under the same
  idempotency key, which the mail service has to remember longer than a day for the repeat to be
  dropped (vednemesicnik/SCRIPT\_\_Mail\_\_Send#64; today it remembers one for 6 hours). One without an answer is sent again only after
  15 minutes, since it may still be on its way; until then the run counts it as not confirmed. A guest's second attempt carries a new link, because the first
  one's token is kept only as its hash.
- **A voters' reminder over the organiser's 300 goes to nobody** and the run is _S chybou_. The
  organiser's own two e-mails count in the 300 and are never held back: at most one a day per meeting.
- **One meeting's error does not stop the others.** The run is then _S chybou_, as it is when an e-mail
  was not confirmed.

**The event check** (`app/jobs/event-check.server.ts`) does at night what a visit to the meeting does, so a change in the calendar shows also in a meeting nobody opened. It fails when the calendar does not
answer. At its end, and at the end of the next job, the guests outside the domain are told what waits in
any meeting (§ E-mail), whatever the calendar answered. An e-mail that did not leave fails neither run:
it is reported, and the meeting's page names its address.

**Past and abandoned** (`app/jobs/closing.server.ts`, `app/data/meeting-closing.server.ts`) reads the
calendar and then decides in one transaction that reads the meeting again (log 0146).

- **The event is read right before the meeting is closed**, whatever the check found half an hour
  earlier, since it may have moved to a later day. When the calendar does not answer, or the organiser's
  delete of the event may still be on its way, the meeting waits for the next night; an unanswered
  calendar fails the run, and so does one that does not know an event whose delete was never answered
  (404), since that is no word of a delete. A delete that turns out to have landed makes the meeting _Zrušeno_.
- **It waits in the meeting's queue** (`calendar/meeting-queue.server.ts`), the one the organiser's
  changes of the event and cancellation wait in.
- **An abandoned meeting is cancelled without an e-mail**, with `cancelled_at` and `is_abandoned`. An
  attempt to confirm is settled first: one whose event exists confirms the meeting instead. A meeting
  whose warning never left is never cancelled; the reminders are then _S chybou_.

**Retention** (`app/jobs/retention.server.ts`, `app/data/retention.server.ts`) strips a past
meeting's event before the meeting, then deletes the rest in one transaction with every condition in its `DELETE`.
The 12 months count on Prague's clock from the end of the event as the row holds it, or from
`cancelled_at`. Everything of the meeting goes by `ON DELETE CASCADE`; a person goes with the last
meeting that invites them. A meeting created within them stays, whatever date its event was given in the calendar.
A pending vote goes once it is replaced, its link is off or voting is over with no date ahead to extend it for, a week after it was sent at the earliest: until then its link says that the vote did not count (`17g`). A confirmed one goes when its address is not invited to the meeting. The removal (`17h`) waits for neither: it deletes the address's rows at once.

- **A past meeting's event stays, without its guests from outside the domain** (log 0155, which
  turned back log 0153's delete): the association's record of when it met and whom from the domain it
  invited. In the meeting's queue, `Calendar.strip` reads the event's guests, description and `etag`
  and patches it under that `etag` with `sendUpdates=none`: every guest whose address is not on
  `AUTHORIZED_DOMAIN` goes, also one added by hand in Google, and so does the description with the
  meeting's link. A booked room is no guest and stays; the kept guests go back as Google holds them,
  their answers included. Nobody gets an e-mail, and no guest's address stays in the calendar after
  the meeting. An event with nothing left to take off gets no patch. Only then is the meeting deleted,
  in a `DELETE` that checks again that it is due and that the event is still its live one. Once the
  meeting is gone the event is the calendar's like one made by hand. A cancelled meeting has no event
  left, since the cancellation deleted it; one that has is deleted with `sendUpdates=none`.
- **An event already gone lets the meeting go**: a 410, or a 404 after which a read finds the event
  deleted or the calendar answering without it (`missing`).
- **Anything else keeps the meeting for the next night** and fails the run: a calendar that does not
  answer or is not shared, an event changed since the read (412), a refused patch, a lost answer.
  The next night's read finds what a lost patch did. A calendar deleted for good keeps its meetings,
  with the guests' data, until somebody acts; as for moving and cancelling, nothing in the app gives
  such an event up (log 0151).

**The session sweep leaves somebody first seen within the last hour.** A sign-in writes the person
before it asks for their groups and writes the session, so for a moment a new one has none.

## E-mail

**The app renders its own e-mails and hands them straight to the mail service** of `schuzky@`,
`SCRIPT__Mail__Send`, through the server kit's `createMailer()`, as Žádosti does (log 0145). An
e-mail's data and its words are apart:

- **`app/mail/send-notice.server.ts`** is the interface the app sends through: each e-mail is data
  (`Notice`), so no action and no job knows a sentence of it.
- **`app/mail/notice-line.server.ts`** renders the data with `noticeEmail()`, one template a file,
  and hands it to the mail service. It answers `refused` when the message itself is wrong and
  `unavailable` when the service may take it later, and never throws.

An invitation carries its kind, the recipient and whether they are a guest, the organiser's name and
address (for Reply-To), the meeting's title, length, deadline and the dates still to come as Prague
wall-clock times, and the link (a guest's personal one, or the meeting's page). A reminder carries
the same. A change of dates adds the added starts, the removed ones, also one that has begun, with
how the recipient had voted there and whether they still have a vote at a date that stayed; a
guest's link in it is a new personal one beside the invitation's. A cancellation adds the dates that
fall through, each with its own start and end, and says whether Google Calendar may write of it too. Of
a confirmed meeting it goes to the guests outside the domain, and to everybody invited when its event was
gone before. The three e-mails about a confirmed meeting add the date and, but for a date that fell, the
place and whether there is a Meet link; a change adds what held before. None carries the description. A cancellation and these three are written past the organiser's 300, as the organiser's own two
e-mails below are (`security.md` § The app as a mailer). The open link's vote confirmation carries
only the recipient, the organiser, the meeting and the link: nothing the visitor typed. The
organiser's two e-mails carry the meeting and the link: the choice of a date the dates still to
come, and the warning the day the meeting is cancelled. They name no organiser and set no Reply-To,
since the organiser is their reader.

**Guests outside the domain are told of a confirmed meeting from a mark, not from the click**
(log 0254). What happened may be learnt by the organiser's request, by anybody's visit or by a job, so:

- **Whoever records the outcome sets `has_guest_news`** in the same transaction
  (`data/guest-news-mark.server.ts`): a date confirmed, an event moved or deleted, a place changed, the
  meeting cancelled. The mark outlives a process that stops before anything is sent.
- **One transaction claims what is to be said** (`data/guest-notices.server.ts`). For each guest it
  compares how the meeting stands with the last e-mail that left or may be on its way
  (`domain/guest-news.ts`), writes the notice with a new personal link beside the earlier ones and what
  it tells (`told_*`), and takes the mark away. Two visits at once therefore tell nobody twice. While a
  cancellation waits for the calendar it writes nothing and the mark stays.
- **`mail/guest-news.server.ts` sends them**, one meeting's after one another, a cancellation to
  everybody among them, so that no older e-mail comes last. The organiser's action waits and says how
  many left. Past 40 seconds from its request it answers without a count and they go on in the
  background. A visit does not wait, and the two night jobs send the rest. On shutdown the app waits up
  to 3 seconds for those on their way. One of the guests' e-mails cut off there is sent again under its own key, and arrives
  twice when the mail service took the first and has forgotten the key by then, as a reminder can.
- **An e-mail without an answer for 15 minutes is settled** by the next visit or night: sent again under
  its own key when it still says what holds, otherwise marked failed and replaced. One that failed is not
  repeated. It counts as possibly received, so a change taken back after it is told.
- **A cancellation to everybody is sent once.** One without an answer for 15 minutes is not repeated:
  the organiser sees its address on the meeting's page, as after one that failed.

**Every e-mail's idempotency key is its notice's `mail_key`** (`app/mail/notice-key.ts`, logs 0147
and 0166): `{key}:{kind}:{noticeId}`, made once when the row is written and read back on every
attempt, never made again. The row's id is a CUID no row is given again, so neither is the key. A
repeat under the same key is the same e-mail, which the mail service drops while it remembers the key.

**Many e-mails leave 8 at a time** (`app/mail/email-sending.ts`). A page waits for its own, so it
starts no other one 40 seconds after its request began (`app/middleware/request-start.server.ts`),
whatever the groups, the directory, a new token and the calendar took before, and what is left is
recorded as failed: a send gives up after 15 seconds, so the page answers before the proxy closes the
silent connection after a minute. The reminders have nobody waiting and send every one, and so do the
e-mails about a confirmed meeting and a cancellation, whose page stops waiting instead.

**No e-mail says what the reader's calendar holds**: free/busy is not stored, and an e-mail would keep
it (`security.md` § Calendar data).

The limits (60 recipients a meeting, 300 a day per organiser, which a cancellation, the e-mails about a confirmed meeting, the choice of a date
and the warning count in and are never refused by, and the open link's own 100 a day per meeting) are the app's alone
(`security.md` § The app as a mailer).

The sending mailbox is a new `schuzky@vednemesicnik.cz` with a mail service of its own, sender
_Schůzky Vedneměsíčník_ (decided 5 Dec 2026), as each app sends from a mailbox of its own
(Žádosti from `zadosti@`, #1288). `oznameni@` was turned down: its one Apps Script quota of
1 500 recipients a day carries the web's sign-in links and account notices, and until #1288
all of Žádosti's mail; Schůzky has no total daily cap, and text an organiser wrote, sent to outside
addresses, should not weigh on the reputation of the mailbox that sends sign-in links.

## Žádosti, the account app

[Žádosti](../../zadosti/docs/architecture.md) (`apps/zadosti`, `zadosti.vednemesicnik.cz`) is where members
and editors-in-chief ask for an account on the domain (decided 23 Nov 2026, named 30 Nov 2026).
Schůzky depends on it only through:

1. a link without personal data (`/form/account?from=schuzky`);
2. `POST /api/v1/requests/status`, in Žádosti's first version, signed with HMAC like the mail
   service under Schůzky's own secret (`STATUS_SECRET_SCHUZKY` there), answering whether a request
   from an address is pending and since which day (`13d`); done, declined or never are all
   `pending: false`.

**The question is asked while the guest's page is drawn** (`app/accounts/request-status.server.ts`),
beside the calendars' estimate, so the page arrives whole and nothing moves on it afterwards. It is
asked only where its answer would show (`hasAccountPrompt()` in `domain/account-prompt.ts`): for a
guest with the meeting cookie and nobody signed in, until the meeting is cancelled or over. No
answer is kept. Žádosti has 500 ms; after a timeout, a network error, a status other than 200 or an
answer outside the contract the page is drawn with the nudge, unless it was put away, and for 60
seconds the process asks nobody, so a dead Žádosti slows only the pages opened in the same half second,
once a minute. A refusal (4xx, or a redirect, never followed) and an answer outside the contract are reported as errors, since they
do not pass by themselves; the rest is only logged. Without `ZADOSTI_STATUS_SECRET` the app never asks.

_Teď ne_ is an island (`AccountNudge`): it hides the nudge and posts `/m/{key}/account-prompt` in the
background, which writes `INVITEE.prompt_dismissed_at`. The answer is awaited by nobody; a write that
did not arrive leaves the nudge for the next visit.

Taking over a guest's meetings after the account exists stays in Schůzky (`15d`), in a version
after the first (decided 5 Dec 2026): on the first sign-in the app looks for guests with the same
name, sends a code to the old address and, once it is entered, rewrites the invitee's address in
meetings that are still running.

## Portál, the intranet

[Portál](../../portal/docs/architecture.md) (`apps/portal`) shows a member what waits for them in
the association's apps. It asks Schůzky `POST /api/v1/portal/waiting` with `{ "email" }` in an
envelope signed with `SOURCE_SECRET_PORTAL` (the server kit's `answerPortalWaiting`, five minutes
either way); without the secret the path answers 404. The path is outside the session, the sign-in
and CSRF (`outsideApi()` in `app/router.ts`): it reads its own body, capped at 4 KiB, and sets no
cookie.

The answer is one `meetings` card, read from the database alone, never from Google
(`app/actions/api/portal/answer-waiting.ts`): the count of the address's meetings tagged _Čeká na
vás_, the number beside _Schůzky_ in the panel (`portalWaiting()` in `domain/overview.ts`), the
nearest last day of voting among them as `dueOn`, and a link to `/`. Somebody with nothing waiting
gets a card of 0; an address Schůzky keeps no sign-in of and finds in no current meeting, an empty
list. Counts, a day and a link only: never a meeting's title, its dates, its invitees or their
votes.

## Configuration

| Variable                                                  | Meaning                                                                                                                                         |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `AUTHORIZED_DOMAIN`                                       | the domain whose accounts may sign in                                                                                                           |
| `INITIAL_ADMIN_EMAIL`                                     | the first administrator, read while there is none; production refuses to start with neither                                                     |
| `APP_ACCOUNT_EMAIL`                                       | `schuzky.app@vednemesicnik.cz`; the only account Settings accepts; required in production                                                       |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                | the Internal OAuth client                                                                                                                       |
| `TOKEN_KEY`, `SESSION_SECRET`                             | encryption of the app account's refresh token (base64 of 32 bytes), sessions; both required in production                                       |
| `GAS_GROUP_MEMBERSHIP_URL`, `GAS_GROUP_MEMBERSHIP_SECRET` | the existing membership script                                                                                                                  |
| `GAS_MAIL_SEND_URL`, `GAS_MAIL_SEND_SECRET`               | the mail service of `schuzky@`, which sends what the app rendered; required in production                                                       |
| `DATABASE_PATH`                                           | SQLite file, `./db/schuzky.sqlite` by default                                                                                                   |
| `APP_ORIGIN`                                              | where the app is reached, `http://localhost:44300` outside production                                                                           |
| `ZADOSTI_ORIGIN`                                          | where Žádosti is reached, `http://localhost:44200` outside production; production refuses to start without it or without `https`                |
| `ZADOSTI_STATUS_SECRET`                                   | signs the status call, the value of `STATUS_SECRET_SCHUZKY` in Žádosti, at least 32 characters; without it the app never asks                   |
| `SOURCE_SECRET_PORTAL`                                    | proves Portál's question of what waits, the value of `SOURCE_SECRET_SCHUZKY` in Portál, at least 32 characters; without it the path answers 404 |
