# Product

What Žádosti does, for whom, and the rules every screen follows. The screens are in the design
canvas ([design-project.md](design-project.md)); anchors such as `10a` point to it. How it is built:
[architecture.md](architecture.md). What it protects: [security.md](security.md).

**Status: built, released as Účty (`ucty-v1.0.0`, #1174) and renamed Žádosti in #1585**. The questions the draft of 30 Nov 2026
raised were decided the same day ([Decisions](#decisions)).

## Purpose

An account on `@vednemesicnik.cz` is the association's working identity: e-mail, Drive, Calendar
and one-click sign-in to its apps. Two kinds of people hold one:

- **members of the association**;
- **editors-in-chief**, whether or not they are members, as a bonus for running the newsroom and
  for easier communication.

**A new member gets an account without asking**: it is created on admission, outside this app.
Žádosti is for the rest: a member whose account was never created, who joined before that rule or
was missed, and an editor-in-chief, who need not be a member at all.

Until now, asking for an account meant writing to somebody who knew whom to ask. Schůzky nudges
its guests towards an account, and the editors-in-chief need the same path, so the
request needs one home of its own (decided 23 Nov 2026 in Schůzky's design, `15e`). Žádosti is that
home, on `zadosti.vednemesicnik.cz`. There:

- an applicant asks for an account and proves their contact address by a code;
- every request has a **kind**, and each kind is a queue of its own, decided by the members of a
  Google group set in Settings; the account queue is decided by the administrator too, always, so
  it works with no group at all;
- a donor asks for a confirmation of a donation for their taxes, the second kind
  ([The donation confirmation](#the-donation-confirmation));
- somebody asks to join the newsroom, the third kind
  ([The enrolment to the newsroom](#the-enrolment-to-the-newsroom)); the editors-in-chief decide, and
  whoever they accept is written to the newsroom's roster in Publikace;
- somebody applies for membership in the association, the fourth kind, with a signed declaration
  ([The application for membership](#the-application-for-membership));
- an administrator, or a member of the account group, checks who asks, creates the account in
  Google's Admin console and marks the request done, or declines it;
- the applicant hears how it ended;
- Schůzky sends people here and asks whether a request is waiting;
- Portál asks how many requests wait for a person, one card per queue they decide, and shows the
  counts on its overview.

The account itself is created by a person in Google's Admin console, never by the app.

## People

| Who                          | How they get in                                                                                                                    | What they can do                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Applicant**                | the public form `/form/account`, no sign-in; a code sent to the contact address proves it                                          | send a request, see that one from the same address is already waiting                                                           |
| **Donor**                    | the public form `/form/donation`, no sign-in; a code sent to the contact address proves it                                         | ask for a confirmation of a donation, see that one for the same year is already waiting                                         |
| **Enrollee**                 | the public form `/form/enrolment`, no sign-in; a code sent to the contact address proves it                                        | ask to join the newsroom, see that their enrolment is already waiting                                                           |
| **Applicant for membership** | the public form `/form/membership`, no sign-in; a code proves the contact address, then a signed declaration sends the application | apply for membership, delete a draft, see that an application is already waiting                                                |
| **Administrator**            | Google sign-in, the account on `AUTHORIZED_DOMAIN` that `ADMIN_EMAIL` names                                                        | always decide the account requests; set each kind's group and connect the app's Google account in Settings, which only they see |
| **Decider**                  | Google sign-in, an account on `AUTHORIZED_DOMAIN` in a kind's group                                                                | see and decide that kind's requests, and no other's                                                                             |
| **Another app**              | a link to `/form/account?from=<app>`; a signed call to `/api/v1/requests/status` (Schůzky) or `/api/v1/portal/waiting` (Portál)    | send a person here; ask whether an account request from an address is waiting; ask how many wait for a person                   |

Whoever decides the account requests should be a Workspace administrator who can create users, or
a person who hands the request to one. The app cannot tell, and does not need to. The
administrator is not a member of any kind's group by being the administrator: another kind's
requests reach them only through its group.

**Whoever decides a kind passes its form on.** Every queue has a button in its header, with every
filter and when nothing waits, that copies the whole address of the kind's form; on a phone _Sdílet_
beside it hands over a sentence with it (`24a`). The address is permanent and the same for
everybody, and nothing records who copied it or where it went. The administrator has it for the
account requests, and for another kind only as a member of its group. Settings and Portál have none.

**A queue shows twenty requests a page** (`24c`), under every filter, with the page numbers under the
last row once there is a second page. The counts beside the filters and in the panel are those of the
whole queue. What waits stands with the longest waiting first, what was decided with the newest
decision first. The way back from a request leads to the filter and the page it was opened from, with
the focus on its name; when the request has left the list, the focus is on the one that took its
place, or on the last one above it. A request opened from an e-mail or from Portál leads back to the
first page of the filter it is in. A page that is gone opens the last one.

The app's own Google account, `zadosti.app@`, is for filing admissions to the association alone.
For everything else the app calls no Google API beyond the sign-in. Its e-mails go through a mail service in Apps Script, and it asks the membership script
whether an address is in a group, like every app of the estate ([architecture.md](architecture.md#identities)).

## The journey

```mermaid
flowchart TB
  subgraph Elsewhere["Schůzky, or a person who passes the address on"]
    N["Požádat o účet<br/>link to /form/account?from=…"]
  end
  subgraph Applicant
    F["Form: name, contact e-mail,<br/>member or editor-in-chief, message"]
    C["Code from the e-mail"]
    S["Request sent"]
    W["A request is already waiting"]
  end
  subgraph Admin["Administrator"]
    E["Notice e-mail"]
    L["List of requests"]
    D["The request: who, proposed address"]
    G["Create the user<br/>in Google's Admin console"]
    OK["Mark done"]
    NO["Decline with a reason"]
  end
  subgraph Mail["E-mails to the applicant"]
    R["Účet je založený"]
    X["Žádost zamítnutá"]
  end
  N --> F --> C --> S
  C -- "a waiting request<br/>from that address" --> W
  S --> E --> L --> D
  D --> G --> OK --> R
  D --> NO --> X
```

What happens outside the app is drawn too: the administrator creates the user in Google's Admin
console, and Google, not the app, delivers the first password (decision 3).

## The donation confirmation

A donor needs a confirmation for their tax return, so most requests come from January to March. The
form at `/form/donation` (`10i`–`10m`) asks for the year of the donation, one of the last three that
are over, and who the donor is:

- a person: name, date of birth;
- a sole trader: name, company number (_IČO_);
- a company: its name and company number;

then the address, the contact address, the one to ten accounts the donation came from, and an
optional note. A Czech account, an IBAN and a company number are checked by their check digits, on
the server and as the donor leaves the field. Without script _Přidat účet_ and _Odebrat_ send the
form and it comes back with a field more or less.

**A person does the rest** (#1058). Whoever is in the donations' group finds the payment in the bank,
fills the confirmation in and sends it from the mailbox `dary@`, then marks the request as sent
(`21b`, `21c`). When the donation is not found, they end the request with a reason, which goes to
the donor word for word (`21d`, `11h`). The app neither sees the bank nor issues the document:
finding the payments (#1607) and issuing the confirmation (#1606) come later.

**The form is open only while the kind has a group.** Until the administrator sets one, every path
under `/form/donation` answers 404; the first save opens it with no deploy, and the group can then
be changed, never taken away. Corrections and questions go to `dary@`, questions about personal data
to `udaje@`.

## The enrolment to the newsroom

Whoever wants to make the magazine asks at `/form/enrolment` (`10n`–`10p`): first name and surname,
the contact address, a phone number, and optionally what they would like to do. The editors-in-chief
decide it, so the kind's group in Settings is theirs.

- **The phone is required**, because the editors-in-chief talk to the person before they decide, and
  by phone or WhatsApp sooner than by e-mail. A Czech number is taken with or without its prefix, any
  other with one; it is kept as it was typed.
- **The form says what an acceptance does**, in few words: the name appears on the web, and the person
  stays on the newsroom's roster until they ask to be deleted. The roster in Publikace takes the name,
  the roles and possibly the address, never the phone.
- **The person says they are at least 15** by sending the form, which asks for no date of birth.
- **No page tells who is on the roster.** The form takes everybody, and only the right code says that
  an enrolment from the address already waits (`10p`), with the first one's data.
- **It is open only where an acceptance can be written.** The kind exists once the deployment names
  Publikace's roster (`ROSTER_SOURCE_URL`, `ROSTER_SOURCE_SECRET`): without it, it is in no queue and
  not in Settings. With it, the form opens with the kind's group, as the donation's does
  (decision 15); until then every path under `/form/enrolment` answers 404.
- **Search engines leave the form out** (`noindex`): people come to it from the web, which says what the
  newsroom is, or from the leaflet's QR code, whose address on the web redirects here (#1689).

**The editors-in-chief talk to the person first, then accept or refuse** (`22a`–`22h`). The page has the
phone, the address and a link that opens WhatsApp with the number; who called whom and how it went is
not recorded.

- **Accepting puts the person on the roster at once**, with the roles chosen in the dialog. The app asks
  Publikace who shares the name or the address, and whoever decides says whom they accept: a new
  person, somebody coming back, or somebody already in the newsroom. An address on the roster belongs to
  one person only, so whoever has the applicant's is the only one it can be, and the dialog names them
  instead of asking. When their name is another one, it warns, shows both names and says what to do when
  the applicant is somebody else: take the address off that record in Publikace first (`22n`).
- **At least one role is chosen**, except for somebody in the newsroom who already has one. An
  acceptance adds roles and an address; it takes nothing away and never renames anybody.
- **A decision cannot be taken back here.** A mistake is put right on the roster, in Publikace.
- **A name can be corrected while the enrolment waits**, and the history keeps the one before. Nothing
  else can: a wrong phone or address is a new enrolment after this one is refused.

**When Publikace does not answer**, nobody guesses (`22i`–`22m`):

- to the question who is on the roster: accepting waits, refusing does not;
- to the acceptance: nobody knows whether the person is there. The enrolment stays _Čeká_ with
  _Přijetí není potvrzené_ in the queue and on its page, no e-mail goes, and _Dokončit přijetí_ asks
  what happened. What was written then is what holds, and nobody gets on the roster twice;
- such an enrolment is refused only once Publikace says it did not write it, and not sooner than 6
  minutes after it was sent, since until then it may still be written; the dialog says from when to
  try. After that the mark goes and the enrolment waits as before. When Publikace did write it, _Nepřijmout_
  leads to finishing the acceptance: the person is on the roster, and an e-mail that says otherwise
  would be false. Somebody unwanted is then moved _Mimo redakci_ in Publikace.

## The application for membership

Whoever wants to join the association applies at `/form/membership` (`10q`–`10y`). It is the one
kind that the code does not send:

1. **The details**: first name and surname, date of birth, address of permanent residence, contact
   address, and optionally a phone.
2. **The code** proves the contact address. The association still sees nothing: this is the
   applicant's **draft**.
3. **The declaration** is a single A4 sheet with the details, the wording the association settled
   (#393) and the lines to sign. It is printed from the page, or saved as a PDF and printed elsewhere.
   An applicant under 18, by the day the sheet is opened, gets a guardian's lines too.
4. **The signed sheet is uploaded**, as a scan or a photo, and that sends the application.

- **A draft lives in the browser that made it** and nowhere else can it be opened. It is deleted 24
  hours after it was made when no code came, and 30 days after the code otherwise; the page says when,
  to the minute, and the applicant can delete it sooner (`10x`), which a shared computer needs.
- **Correcting the details** with the same address changes the draft at once and asks for a new
  printout. Another address is a new draft with a code of its own, which replaces the first at once.
  A sheet sent from a page that still shows the old details is not taken: the applicant is asked to print
  a new one.
- **That an application already waits** is said only after the right code, or at the upload when it
  came from another browser meanwhile.
- **Sending twice makes one application**, with the same code. The code (`VDM-7K3Q-2P`) is what the
  applicant names it by in a question to `clenstvi@`.
- **What cannot be saved is said**: a file that is missing, too large, of another type or not stored
  leaves the draft as it was, and nothing is recorded as sent.
- **The app does not read the sheet.** It knows that a file came and of which type, not whether it is
  signed. The leadership looks at that.
- **Sending makes nobody a member**, and the page, the e-mail and the form say so. No page promises a
  date or mentions a refusal.
- **The page says who will see the name**: once admitted, for as long as they are a member, everybody with
  an account on the domain sees the first name and surname in the list of members, and nothing else.
- **Search engines leave the form out**, and no page of the web links to it: a person gets the address from whoever decides the applications, who copies it from their queue, or from the manual, and the web's old address leads there.

**Only the leadership's group sees what was sent**, not the administrator, who sets the group.

- **The queue** (`23a`) lists the applications that wait, the longest first, by the day they were sent.
  Waiting is their only state, so there is no filter.
- **An application** (`23b`) shows its details in the order the declaration has them, and the signed sheet
  under them, to be compared line by line. A photo is shown on the page; a photo and a PDF both open in
  a tab of their own, as they were uploaded. For an applicant who was under 18 on the day of sending it
  says so, and that a guardian had to sign too.
- **The leadership records the admission** (`23e`) once the general assembly has decided: the day of the
  decision, from the day of sending to today, and nothing else. The app files the declaration on the
  shared drive, adds a row to the members' sheet, _Členové spolku_, mails the applicant and deletes the
  application here. An admission cannot be taken back in the app.
- **When Google does not finish it** (`23g`), the application waits with a mark for anybody of the group
  to finish it. The day entered first holds, nothing is filed or written twice, and until then the
  application can neither be closed nor age out. When Google wrote nothing at all, the application waits
  as before.
- **When only the e-mail did not go** (`23h`), it can be sent again, or the application finished
  without it once the applicant was told another way.
- **Without the app's account** (`23f`) the page says whom to ask, and the application can only be closed.
- **The queue and its empty state link to the members' sheet**, where whoever was admitted is found.
- **The page says until when an admission can be recorded** before the application is deleted. An e-mail
  about its receipt or to the group that did not go is a line of the
  history and nothing more, since the applicant saw the application's code on the page.
- **The leadership may close an application without an admission** (`23i`), such as one sent by
  mistake or twice. It is deleted at once with its declaration, no reason is asked, and the applicant
  gets no message, since an application is never refused (#393).
- **An address of an application that is gone** says the ways one goes: an admission recorded, closed,
  or 12 months after sending (`23d`).

## States

Each kind of request owns its states and its actions (decision 13).

### An account request

_Založeno_ and _Zamítnuto_ are this kind's words for `done_at` and `declined_at`; an enrolment has
its own for the same two.

The state is derived from timestamps, as in Publikace, and never stored as an enum.

```mermaid
stateDiagram-v2
  state "Neověřená" as unverified
  state "Čeká" as waiting
  state "Založeno" as done
  state "Zamítnuto" as declined

  [*] --> unverified: form sent, code mailed
  unverified --> waiting: the right code within 15 minutes
  unverified --> [*]: no code within 24 hours, deleted
  waiting --> done: Označit jako založené
  waiting --> declined: Zamítnout, with a reason
  done --> [*]: deleted after the retention period
  declined --> [*]: deleted after the retention period
```

- **Neověřená** is not a request yet. The administrator never sees it and no other app hears of
  it. It exists only so that the code has something to confirm.
- **Čeká** is what the list shows and what the status API answers _yes_ to.
- **Založeno** keeps who marked it done and when. The address the administrator created lives in
  the Admin console, not in the app (decision 3).
- **Zamítnuto** keeps the reason, which goes to the applicant word for word.

A request that is _Čeká_ can be corrected by an administrator (a typo in the name), never by the
applicant: a second request from the same address is refused and the waiting one is shown
instead.

### A donation request

It has one state, _Čeká_, and deciding it deletes it (decision 14):

```mermaid
stateDiagram-v2
  state "Neověřená" as unverified
  state "Čeká" as waiting

  [*] --> unverified: form sent, code mailed
  unverified --> waiting: the right code within 15 minutes
  unverified --> [*]: no code within 24 hours, deleted
  waiting --> [*]: Označit jako odeslané, deleted at once
  waiting --> [*]: Ukončit bez potvrzení, deleted once the e-mail with the reason went
```

- **Označit jako odeslané** sends nothing: the confirmation went from `dary@` by hand. The dialog
  repeats the year and the address, since the deletion cannot be taken back.
- **Ukončit bez potvrzení** sends the reason first. When the mail service does not take it, nothing
  is deleted, the dialog stays with the reason and the history says so; the same button tries again,
  and the donor never gets the e-mail twice.
- Whoever comes second gets the queue with _Žádost už je vyřízená_, and the link of a notice whose
  request is gone says that decided requests are deleted (`21e`).
- **A waiting request is never deleted by itself**, however old: the donor waits for an answer.

### An enrolment

```mermaid
stateDiagram-v2
  state "Neověřená" as unverified
  state "Čeká" as waiting
  state "Čeká, Přijetí není potvrzené" as unconfirmed
  state "Přijato" as accepted
  state "Nepřijato" as refused

  [*] --> unverified: form sent, code mailed
  unverified --> waiting: the right code within 15 minutes
  unverified --> [*]: no code within 24 hours, deleted
  waiting --> accepted: Přijmout do redakce, Publikace wrote it
  waiting --> unconfirmed: Přijmout do redakce, Publikace did not answer
  unconfirmed --> accepted: Dokončit přijetí
  unconfirmed --> waiting: Publikace says it was not written, 6 minutes after it was sent
  unconfirmed --> refused: Nepřijmout, Publikace had not written it
  waiting --> refused: Nepřijmout, with a reason
  accepted --> [*]: deleted after the retention period
  refused --> [*]: deleted after the retention period
```

- **Přijato** keeps who accepted, what the roster did (a new record, a return, somebody already
  there), the roles chosen and the name the person has there. The roster itself is Publikace's and
  may have changed since.
- **Nepřijato** keeps the reason, which goes to the person word for word.
- **An unconfirmed acceptance is a mark, not a state**: the enrolment still waits and still counts, and
  its name cannot be corrected, since Publikace may have written it. The mark goes once Publikace says
  that it did not and no longer can.

### An application for membership

```mermaid
stateDiagram-v2
  state "Neověřená" as unverified
  state "Neověřená, a draft" as draft
  state "Čeká" as waiting
  state "Čeká, an admission to finish" as unfinished
  state "Přijato" as admitted

  [*] --> unverified: details sent, code mailed
  unverified --> draft: the right code within 15 minutes
  unverified --> [*]: no code within 24 hours, deleted
  draft --> [*]: deleted by the applicant, or after 30 days
  draft --> waiting: the signed declaration uploaded
  waiting --> [*]: closed without an admission, or 12 months after sending, deleted
  waiting --> unfinished: Google stored or wrote only a part, or did not answer
  waiting --> admitted: in the members' sheet
  unfinished --> admitted: finished by anybody of the group
  unfinished --> waiting: found out that nothing had been written
  admitted --> [*]: the e-mail went, or finished without it, deleted
```

- **The draft is not a state of its own**: the request is unverified until the declaration comes, so
  no queue, count or other app hears of it.
- **The deletion comes after the last day named on the page**, the same day 12 calendar months after
  sending on the association's clock, that day included. The nightly job deletes the application, so
  it goes within a day after.
- **An admission under way is not a state of its own either**: the application still waits, with
  _Přijetí není potvrzené_ (nobody knows whether the last step was done) or _Přijetí není dokončené_ (the
  declaration is filed and the row is not) under its name in the queue. _Přijato_ is seen only while the
  e-mail has not gone.

## The address

The applicant does not choose the address (decided 23 Nov 2026). The app **proposes** one from
the name, and the administrator creates it, or another, in the Admin console:

1. first name and last name, lower case, without diacritics: `Petr Malý` → `petr.maly`;
2. two surnames joined by a hyphen: `jana.novakova-dvorakova`;
3. a number only when that address is taken, with no separator: `petr.maly2` (decision 5). The
   app proposes the base form, since it cannot see which addresses are taken; the number is the
   administrator's, in the Admin console;
4. the proposal is a hint, not a promise, and only the administrator's screens and the notice
   e-mail show it. The app never learns which address was created, so no screen and no e-mail to
   the applicant says it.

The form shows no address, not even as an example: it only asks for the name as the applicant
wants it in the address. The sign-in details come in Google's own e-mail, and an applicant who
does not find the address there answers _Účet je založený_, which goes to the administrator. The
app does not check that an address is free (decision 4): the Admin console refuses a taken one.

## Rules every screen follows

- **No personal data in a link.** Another app links to `/form/account?from=<app>` and nothing else; `from`
  only says which app sent the person. An unknown `from` is ignored.
- **Nothing leads back.** Žádosti holds no way into what the person came from: a guest from Schůzky
  reaches their meeting only through the personal link Schůzky e-mailed them, and Schůzky's `/` is a
  sign-in a guest cannot pass. Schůzky opens Žádosti in a new tab, so the page after the code says how
  to return: to the meeting still open, or through the newest personal link from Schůzky's e-mail
  (`10c`, `10d`).
- **The address is proven before anybody sees the request.** Neither the administrator nor
  another app learns of a request whose code was not entered.
- **One waiting request per kind and address**, and for a donation per year and donor too: one
  mailbox may ask for two years, or for a person and their company. A second one is not a new
  request; the page says the first is waiting and since when.
- **The app creates no account and holds no password.** A password never passes through the app,
  its database or its e-mails.
- **An e-mail goes only after the change is committed**, because it cannot be taken back. The one
  exception ends a donation request: the change deletes what the e-mail needs, so the e-mail goes
  first, under one key per request.
- **Texts carry only the next step.** The confirmation says that an administrator will write; the
  e-mail that the account exists says where the password comes from; nothing announces steps
  further ahead.
- **Eligibility is the administrator's decision.** The applicant says whether they are a member or
  an editor-in-chief; the app checks nothing against the membership records in the first version
  (decision 2).

## E-mails

| E-mail        | To                                          | When                    | Carries                                                                                                                                             |
| ------------- | ------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code          | the contact address                         | the form is sent        | the code under the logo, and nothing the form carried: no name, no link, no Reply-To (as the membership application)                                |
| Notice        | the administrator's address (`ADMIN_EMAIL`) | the code is entered     | who, which role, the message, the proposed address, a link to the request, Reply-To the contact address the code proved                             |
| Account ready | the contact address                         | _Označit jako založené_ | that the account is created, that the sign-in details come in Google's own e-mail, to answer if the address is missing, Reply-To the notice address |
| Declined      | the contact address                         | _Zamítnout_             | the reason as the administrator wrote it, Reply-To the notice address                                                                               |

A donation request's e-mails (`11f`–`11h`):

| E-mail | To                              | When                    | Carries                                                                                                    |
| ------ | ------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| Code   | the contact address             | the form is sent        | the code, and nothing the form carried                                                                     |
| Notice | the address of the kind's group | the code is entered     | the year and a link, nothing of the donor and no Reply-To: the app deletes the request, the inboxes do not |
| Ended  | the contact address             | _Ukončit bez potvrzení_ | the reason as it was written, that the data is deleted, Reply-To `dary@`                                   |

The confirmation itself is no e-mail of the app.

An enrolment's e-mails (`11i`–`11l`):

| E-mail   | To                              | When                                          | Carries                                                                                                                                 |
| -------- | ------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Code     | the contact address             | the form is sent                              | the code, and nothing the form carried                                                                                                  |
| Notice   | the address of the kind's group | the code is entered                           | that an enrolment waits and a link, nothing of the person and no Reply-To: the app deletes the enrolment in the end, the inboxes do not |
| Accepted | the contact address             | _Přijmout_ or _Dokončit_, once it is recorded | the roles chosen and that the name will be on the web within the hour, Reply-To `redakce@`                                              |
| Refused  | the contact address             | _Nepřijmout_                                  | the reason as it was written, Reply-To `redakce@`                                                                                       |

The answers go to the newsroom's public address. The group only decides and gets the notice, so it can stay closed to mail from outside.

An application's e-mails (`11m`–`11p`):

| E-mail   | To                              | When                                                    | Carries                                                                                                                                                                               |
| -------- | ------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code     | the contact address             | the details are sent, or corrected with another address | the code, and nothing the form carried                                                                                                                                                |
| Received | the contact address             | the declaration is stored                               | that the association decides and sending makes nobody a member, the application's code, that it is deleted when no admission is recorded in 12 months, Reply-To `clenstvi@`           |
| Notice   | the address of the kind's group | the declaration is stored                               | that an application waits and a link, nothing of the person and no Reply-To; the declaration is never attached                                                                        |
| Admitted | the contact address             | the row is in the members' sheet                        | that the association admitted them, the application's code, that the application with its declaration is kept without a time limit, Reply-To `clenstvi@`; not the day of the decision |

When _Admitted_ does not go, the application stays until it does (`23h`). When _Received_ does not go, the application still holds; the page after sending therefore promises no
e-mail, shows the code itself, and the history says what did not go.

The notice goes once per request and is never repeated: the panel's count of waiting requests
stands in for a reminder. When the mail service does not take it, the request still waits, the
applicant still sees it sent, and its history says _Nepodařilo se odeslat upozornění na žádost_.
Only an e-mail to the applicant after a decision offers _Poslat znovu_.

Every e-mail ends as Publikace's do, with the kit's `houseEnding`: _S pozdravem_, the magazine,
a line about answering where an answer reaches somebody (the notice and _Declined_; never the
code), the association with its IČO, and why the e-mail came.

The wording goes through the copywriter (`/ask-copy`) once the canvas draws it.

## Limits

| What                                                                                | Limit                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name                                                                                | first and last name, each up to 60 characters                                                                                                                                                     |
| An enrolment's name                                                                 | first and last name, each up to 49 characters, so that the whole fits the roster's 100                                                                                                            |
| An enrolment's phone                                                                | 9 digits, a Czech number, also after `+420` or `00420`; another country's with `+` or `00` and 8 to 15 digits, the country code included; spaces, dots, dashes, slashes and brackets between them |
| An application for membership                                                       | first name and surname each up to 100 characters, the address up to 300, the phone as an enrolment's                                                                                              |
| A signed declaration                                                                | one PDF, JPEG or PNG, up to 8 MB, received within 120 s; all of them together up to 200 MB                                                                                                        |
| Message for the administrator, a donor's note, or what an enrollee would like to do | plain text, up to 1 000 characters                                                                                                                                                                |
| A donation's year                                                                   | one of the last three that are over, by the clock in Prague; a form open over New Year may still send its oldest one                                                                              |
| A donation's accounts                                                               | 1 to 10, each once                                                                                                                                                                                |
| A donor's company name, street; town                                                | up to 200 characters; up to 100                                                                                                                                                                   |
| Code                                                                                | 8 characters, valid 15 minutes, 5 attempts; only the newest counts                                                                                                                                |
| Contact address                                                                     | for an account never on the association's domain                                                                                                                                                  |
| Codes to one address                                                                | 3 in the last 60 minutes                                                                                                                                                                          |
| A form sent                                                                         | not sooner than 1 s after it was drawn, with a valid stamp and the hidden field empty; otherwise it is answered as sent and does nothing                                                          |
| Forms from one IP address                                                           | 10 in the last 60 minutes; 20 for an enrolment or an application for membership, since a class sends them from one school's network; each upload of a declaration counts as one                   |
| E-mails started from the public page                                                | `PUBLIC_MAIL_PER_DAY` in any 24 hours for the whole app, 100 unless set; the notice to the administrator, one per verified request, is not counted                                                |
| Reason for declining, or for ending a donation request                              | plain text, up to 1 000 characters                                                                                                                                                                |
| A queue's page                                                                      | 20 requests; a shorter list has no page numbers                                                                                                                                                   |
| A session (administrators)                                                          | 7 days from sign-in, fixed                                                                                                                                                                        |

The limits on codes, forms and the daily e-mails are one count for all the forms: an enrolment or an
application for membership is refused once 20 forms of any kind came from an address, the others once
10 did.

## Decisions

Decided on 30 Nov 2026 from the questions of the first draft; the canvas lists them on
`03 K rozhodnutí` (`03b`), each as _Rozhodnuto 30. 11. 2026_.

1. **One administrator**, the account `ADMIN_EMAIL` names, today `admin@`: acting on an account
   request takes the Admin console, which needs a Workspace administrator, and the estate keeps
   that right in `admin@` (decision 4). Nobody is added or removed in the app; another account is
   another deploy, and the app makes its list match the variable at every start. The administrator
   changes Settings and always decides the account requests. Decided 30 Nov, changed 2 Dec 2026
   (#1189) and 20 Dec 2026 (#1586).
2. **Eligibility is not checked by the app.** The applicant chooses _člen spolku_ or
   _šéfredaktor(ka)_, the only two roles, and the administrator decides; the administrator can
   open the members' sheet _Členové spolku_ and checks a member there. Requests from members
   are the exceptions (a new member gets an account on admission), too few to earn two signed
   calls into the members' sheet and Publikace's access list. A later version may show a hint
   _v evidenci členů: ano / ne_.
3. **Google delivers the first password.** The administrator creates the user in the Admin
   console and has Google send the sign-in details to the contact address, which works for an
   address outside the domain; Google asks for a new
   password at the first sign-in. The app's _Účet je založený_ e-mail says that the account is
   created, that the sign-in details come in a separate e-mail from Google, and to answer it if the
   address is missing. The app neither asks for nor keeps the created address, which it could not
   check (#1222, log 0108). No password passes through the app.
4. **The app does not check that an address is free.** That needs the Admin SDK, an
   administrator's right the estate keeps in scripts under `admin@`. The Admin console refuses a
   taken address, and the administrator picks another there.
5. **The address pattern.** A repeated name takes a number with no separator, the first repeat
   `2`: `petr.maly2`. Two surnames are joined by a hyphen: `jana.novakova-dvorakova`. The dot
   stays the one separator between first name and surname. An address already on the domain in
   another form stays as it is.
6. **Mail.** Every e-mail is sent by Žádosti's own mailbox, `zadosti@`, through its mail service,
   under the name _Žádosti Vedneměsíčník_, as Publikace's go from `publikace@` and Schůzky's from
   `schuzky@`. The notice of a new request goes to the administrator's address
   (`ADMIN_EMAIL`), which is also the Reply-To of the e-mails saying how a request ended (never
   the code's), so the applicant answers the one who decided. Changing it is a deploy.
7. **Retention.** A decided request is deleted 6 months after the decision, an unverified one
   after 24 hours. Six months answer _did I ask?_ and _who decided_; a request is no record of
   admission. An application for membership is one, so it has terms of its own (decision 18).
8. **The role is recorded.** An account request keeps _member_ or _editor-in-chief_, its role, so
   the administrator can find the editors-in-chief's accounts later. What happens to an account when an
   editor-in-chief stops is the association's policy, decided outside this app.
9. **The status API comes with the first version.** It is one query and one signed endpoint, and
   Schůzky needs it for `13d`.
10. **Only Schůzky links here** (`13b`), as Schůzky's own issue. Not the membership approval
    e-mail, since a new member gets an account on admission; not the website's membership page;
    not Publikace, whose users already have one. An editor-in-chief learns the address from
    another editor-in-chief, from the member of the association who looks after the
    communication with the editors-in-chief, or from whoever decides the account requests, who
    copies it from the queue.
11. **Each kind of request is decided by its Google group.** The kinds live in the code, with their
    words; each kind's group lives in Settings, where the administrator sets it, and every change
    is kept with who made it. Membership is asked of the membership script
    (`SCRIPT__Auth__Group_Membership`), as Portál and Publikace ask. A group the script does not
    know counts as no member; an answer the script did not give is unknown, and an unknown kind
    shows nothing of its requests, only a strip saying so. The account kind may have no group, and
    then its requests are the administrator's alone; any other kind needs one, since nobody else
    sees it. Decided 20 Dec 2026 (#1586).
12. **The app is signed in from its root, and each kind's public form has a path of its own.** The
    administration stands at the top: `/` leads to the first queue or to the sign-in, then
    `/requests`, `/settings`, `/sign-in`. The public forms are under `/form/<kind>`, the account's
    at `/form/account` with its code step and its result beneath it; the later kinds take
    `/form/donation`, `/form/enrolment` and `/form/membership`, each added with its kind. Only
    `/form/…` and `/api/…` run without a session, as only Publikace's shared links and its API do.
    `/` offers no choice of form: every form is reached by a link that names it. The paths from before (`/admin/…`, `/code`,
    `/sent`) answer 404: the form had not been used, so no old link had to keep working. Decided
    20 Dec 2026 (#1586).
13. **Each kind owns its states, its actions and its notice.** The account's _Založeno_ and
    _Zamítnuto_, _Označit jako založené_ and _Zamítnout_ are the account's alone; another kind gets
    its own in its own issue (the donation confirmation's are decision 14, the enrolment's decision
    17, the admission's decision 19). The two columns of a decision, `done_at` and `declined_at`,
    are shared, and each kind says them in its own words. A new request's
    notice goes to its kind's group address; the account kind keeps `ADMIN_EMAIL`. Decided
    20 Dec 2026 (#1586).
14. **Deciding a donation request deletes it.** The confirmation is sent from `dary@` by a person,
    and the request's data goes once it is sent (#1058, 13 Nov 2026), so marking it as sent is the
    deletion. Nothing stays, neither a row of history nor a count: a list of who asked would be the
    data again, and `dary@` holds the confirmation that went. The backups in the bucket leave
    donation requests out, so the only copies are the volume's daily snapshots, kept 5 days, which
    is what the form tells the donor. Decided 21 Dec 2026 (#1587).
15. **A donation form opens with its group, not with a release.** Setting the kind's group in
    Settings opens it, so there is no release gate, and nobody can ask before somebody can decide.
    Decided 21 Dec 2026 (#1587).
16. **An enrolment is a request here, and an accepted one goes on Publikace's roster.** It was kept in
    a sheet, which the roster never heard of. The form is here whole, at
    `/form/enrolment`; the web keeps only the invitation (#1689). The kind exists only where the roster can be written to, since an
    acceptance that ends in this app would admit nobody. Decided 22 Dec 2026 (#1592).
17. **Publikace writes an acceptance first, then this app, then the e-mail goes.** The other way round
    would tell somebody they are in the newsroom while the roster has never heard of them. When
    Publikace does not answer, the enrolment waits with a mark until a person finishes it, and the app
    never finishes it by itself: least of all from _Nepřijmout_, where the e-mail would welcome
    somebody the editors-in-chief had just turned down. A decided enrolment is kept 6 months, as an
    account request is (decision 7), not the 12 of the sheet. Decided 22 Dec 2026 (#1688, log 0187).
18. **An application for membership is a request here, and its signed declaration is a file beside the
    database.** The draft waits on the server, not in a cookie as it was on the web, so that the details are
    typed once and the applicant can print elsewhere; the association does not see it. An application
    whose admission is not recorded within 12 months of sending is deleted with its declaration, and an
    admitted one is kept without a limit, as #393 decided. The web's
    old address of the form leads here (#1803).
    Decided 25 Dec 2026 (#1593, log 0208).
19. **An admission is written to Google first, then the e-mail goes, then the application is deleted.**
    The members' sheet and the shared drive are the register the association has to keep, so nobody is
    welcomed before they are in it, and nothing is deleted here before it is there. The app adds the
    row and uses nothing that stands in the others: an admission is corrected in the sheet, by a
    person. Whatever was cut short is finished by a person, never by the app on its own. Decided
    25 Dec 2026 (#1594, log 0209).
20. **The database holds requests only, never what a request led to.** A member of the association is
    kept in the Google sheet _Členové spolku_, as a member of the newsroom is on Publikace's roster.
    People write into the sheet too: members from before the app, corrections, the end of a
    membership. The app adds its rows below theirs and never changes one it did not write. From it a
    formula lists the members' names alone for everybody with an account on the domain. The sheet
    of applications the web's form wrote to, _Přihlášky do spolku_, went with its script (#1809).
    Decided 25 Dec 2026 (#1813, #1818, log 0211).
