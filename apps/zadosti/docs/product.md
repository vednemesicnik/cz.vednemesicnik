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
  it works with no group at all. Only the account kind exists yet; the donation confirmations come
  next (#1587);
- an administrator, or a member of the account group, checks who asks, creates the account in
  Google's Admin console and marks the request done, or declines it;
- the applicant hears how it ended;
- Schůzky sends people here and asks whether a request is waiting;
- Portál asks how many requests wait for a person, one card per queue they decide, and shows the
  counts on its overview.

The account itself is created by a person in Google's Admin console, never by the app.

## People

| Who               | How they get in                                                                                                                 | What they can do                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Applicant**     | the public form `/form/account`, no sign-in; a code sent to the contact address proves it                                       | send a request, see that one from the same address is already waiting                                         |
| **Administrator** | Google sign-in, the account on `AUTHORIZED_DOMAIN` that `ADMIN_EMAIL` names                                                     | always decide the account requests; set each kind's group in Settings, which only they see                    |
| **Decider**       | Google sign-in, an account on `AUTHORIZED_DOMAIN` in a kind's group                                                             | see and decide that kind's requests, and no other's                                                           |
| **Another app**   | a link to `/form/account?from=<app>`; a signed call to `/api/v1/requests/status` (Schůzky) or `/api/v1/portal/waiting` (Portál) | send a person here; ask whether an account request from an address is waiting; ask how many wait for a person |

Whoever decides the account requests should be a Workspace administrator who can create users, or
a person who hands the request to one. The app cannot tell, and does not need to. The
administrator is not a member of any kind's group by being the administrator: another kind's
requests reach them only through its group.

The app has no Google account of its own in the first version: it calls no Google API beyond the
sign-in. Its e-mails go through a mail service in Apps Script, and it asks the membership script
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

## States

### Request

These are the account request's states. Each kind of request owns its states and its actions:
`done_at` and `declined_at`, _Založeno_ and _Zamítnuto_, are the account's, and another kind gets
states of its own in its own issue, once what produces them is designed (decision 13).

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
- **One waiting request per kind and address.** A second one is not a new request; the page says the first
  is waiting and since when.
- **The app creates no account and holds no password.** A password never passes through the app,
  its database or its e-mails.
- **An e-mail goes only after the change is committed**, because it cannot be taken back.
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

The notice goes once per request and is never repeated: the panel's count of waiting requests
stands in for a reminder. When the mail service does not take it, the request still waits, the
applicant still sees it sent, and its history says _Nepodařilo se odeslat upozornění na žádost_.
Only an e-mail to the applicant after a decision offers _Poslat znovu_.

Every e-mail ends as Publikace's do, with the kit's `houseEnding`: _S pozdravem_, the magazine,
a line about answering where an answer reaches somebody (the notice and _Declined_; never the
code), the association with its IČO, and why the e-mail came.

The wording goes through the copywriter (`/ask-copy`) once the canvas draws it.

## Limits

| What                                 | Limit                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name                                 | first and last name, each up to 60 characters                                                                                                      |
| Message for the administrator        | plain text, up to 1 000 characters                                                                                                                 |
| Code                                 | 8 characters, valid 15 minutes, 5 attempts; only the newest counts                                                                                 |
| Contact address                      | never on the association's domain                                                                                                                  |
| Codes to one address                 | 3 in the last 60 minutes                                                                                                                           |
| A form sent                          | not sooner than 1 s after it was drawn, with a valid stamp and the hidden field empty; otherwise it is answered as sent and does nothing           |
| Forms from one IP address            | 10 in the last 60 minutes                                                                                                                          |
| E-mails started from the public page | `PUBLIC_MAIL_PER_DAY` in any 24 hours for the whole app, 100 unless set; the notice to the administrator, one per verified request, is not counted |
| Reason for declining                 | plain text, up to 1 000 characters                                                                                                                 |
| A session (administrators)           | 7 days from sign-in, fixed                                                                                                                         |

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
   open the membership sheet _Přihlášky do spolku_ and checks a member there. Requests from members
   are the exceptions (a new member gets an account on admission), too few to earn two signed
   calls into the membership sheet and Publikace's access list. A later version may show a hint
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
   admission, unlike a membership application, which is kept 12 months.
8. **The role is recorded.** An account request keeps _member_ or _editor-in-chief_, its role, so
   the administrator can find the editors-in-chief's accounts later. What happens to an account when an
   editor-in-chief stops is the association's policy, decided outside this app.
9. **The status API comes with the first version.** It is one query and one signed endpoint, and
   Schůzky needs it for `13d`.
10. **Only Schůzky links here** (`13b`), as Schůzky's own issue. Not the membership approval
    e-mail, since a new member gets an account on admission; not the website's membership page;
    not Publikace, whose users already have one. An editor-in-chief learns the address from
    another editor-in-chief or from the member of the association who looks after the
    communication with the editors-in-chief.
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
    `/form/donation`, `/form/membership` and `/form/enrolment`, each added with its kind. Only
    `/form/…` and `/api/…` run without a session, as only Publikace's shared links and its API do.
    `/` offers no choice of form: the membership form must stay hidden until it is opened (#1593),
    and every form is reached by a link that names it. The paths from before (`/admin/…`, `/code`,
    `/sent`) answer 404: the form had not been used, so no old link had to keep working. Decided
    20 Dec 2026 (#1586).
13. **Each kind owns its states, its actions and its notice.** The account's _Založeno_ and
    _Zamítnuto_ (`done_at`, `declined_at`), _Označit jako založené_ and _Zamítnout_ are the
    account's alone; another kind gets its own in its own issue, once what produces its states is
    designed (the donation confirmation's in #1607, the admission's in #1594). A new request's
    notice goes to its kind's group address; the account kind keeps `ADMIN_EMAIL`. Decided
    20 Dec 2026 (#1586).
